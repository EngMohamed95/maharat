import { Controller, Get, Module } from "@nestjs/common";
import { APP_GUARD, NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ThrottlerModule } from "@nestjs/throttler";
import cookieParser from "cookie-parser";
import { Public } from "../auth/auth.decorators";
import { ClientThrottlerGuard, trustedProxies } from "./client-limits";

@Controller()
class Probe {
  @Public() @Get("open") open() { return { ok: true }; }
  @Get("private") closed() { return { ok: true }; }
}
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 2 }])],
  controllers: [Probe],
  providers: [{ provide: APP_GUARD, useClass: ClientThrottlerGuard }],
})
class ProbeModule {}

describe("client limits", () => {
  let app: NestExpressApplication, url: string;
  beforeAll(async () => {
    app = await NestFactory.create<NestExpressApplication>(ProbeModule, { logger: false });
    app.set("trust proxy", trustedProxies(undefined));
    app.use(cookieParser());
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
  });
  afterAll(() => app.close());
  const hit = async (path: string, ip: string, session?: string) =>
    (await fetch(url + path, { headers: { "x-forwarded-for": ip, ...(session ? { cookie: "maharat_session=" + session } : {}) } })).status;

  it("counts visitors behind the local proxy separately", async () => {
    for (let i = 1; i <= 5; i++) expect(await hit("/open", "203.0.113." + i)).toBe(200);
  });
  it("limits one address on public routes even with changing cookies or forged leading addresses", async () => {
    const codes = [];
    for (let i = 0; i < 3; i++) codes.push(await hit("/open", `198.51.100.${i}, 203.0.113.50`, "made-up-" + i));
    expect(codes).toEqual([200, 200, 429]);
  });
  it("limits signed-in routes per session", async () => {
    for (const user of ["a", "b", "c"]) {
      expect(await hit("/private", "203.0.113.60", user)).toBe(200);
      expect(await hit("/private", "203.0.113.60", user)).toBe(200);
    }
    expect(await hit("/private", "203.0.113.60", "a")).toBe(429);
  });
  it("accepts only a valid hop count", () => {
    expect(trustedProxies("2")).toBe(2);
    for (const value of ["", "0", "true", "99"]) expect(typeof trustedProxies(value)).toBe("function");
    const trusted = trustedProxies(undefined) as (address?: string) => boolean;
    for (const address of [undefined, "127.0.0.1", "::1", "::ffff:10.0.0.1", "172.31.0.1"]) expect(trusted(address)).toBe(true);
    for (const address of ["8.8.8.8", "172.32.0.1", "100.1.1.1", "2606:4700::1"]) expect(trusted(address)).toBe(false);
  });
});
