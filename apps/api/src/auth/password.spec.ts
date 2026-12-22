import { randomBytes } from "node:crypto";
import { hash as legacyHash, verify as legacyVerify } from "argon2";
import { hash, verify } from "./password";

it("accepts existing credentials and produces compatible single-lane Argon2id hashes", async () => {
  const password = randomBytes(24).toString("hex");
  const legacy = await legacyHash(password);
  expect(await verify(legacy, password)).toBe(true);
  expect(await verify(legacy, password + "x")).toBe(false);
  const current = await hash(password);
  expect(current).toContain("$argon2id$v=19$m=65536,t=3,p=1$");
  expect(await verify(current, password)).toBe(true);
  expect(await verify(current, password + "x")).toBe(false);
  expect(await legacyVerify(current, password)).toBe(true);
}, 15000);
