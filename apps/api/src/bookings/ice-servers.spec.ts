import { createHmac } from "node:crypto";
import { iceServers } from "./ice-servers";

const env = process.env;
const end = new Date(1_800_000_000_000);
beforeEach(() => {
  process.env = { ...env };
  for (const key of ["STUN_URLS", "TURN_URLS", "TURN_SECRET", "TURN_USERNAME", "TURN_CREDENTIAL"]) delete process.env[key];
});
afterEach(() => { process.env = env; });

describe("ICE servers", () => {
  it("offers public STUN without configuration", () => {
    const servers = iceServers("user", end);
    expect(servers).toHaveLength(1);
    expect(servers[0].urls.every((url) => url.startsWith("stun:"))).toBe(true);
  });
  it("issues a coturn credential that expires after the lesson and hides the secret", () => {
    process.env.TURN_URLS = "turn:t.sample.org:3478, turns:t.sample.org:5349";
    process.env.TURN_SECRET = "shared";
    const turn = iceServers("user", end)[1];
    expect(turn.urls).toEqual(["turn:t.sample.org:3478", "turns:t.sample.org:5349"]);
    expect(turn.username).toBe("1800000600:user");
    expect(turn.credential).toBe(createHmac("sha1", "shared").update("1800000600:user").digest("base64"));
    expect(JSON.stringify(iceServers("user", end))).not.toContain("shared");
  });
  it("supports a fixed login and ignores TURN without credentials", () => {
    process.env.TURN_URLS = "turn:t.sample.org";
    expect(iceServers("user", end)).toHaveLength(1);
    process.env.TURN_USERNAME = "name";
    process.env.TURN_CREDENTIAL = "pass";
    expect(iceServers("user", end)[1]).toEqual({ urls: ["turn:t.sample.org"], username: "name", credential: "pass" });
  });
});
