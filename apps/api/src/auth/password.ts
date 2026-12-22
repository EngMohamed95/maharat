import { Algorithm, hash as encode, verify } from "@node-rs/argon2";

// Keep the original memory and iteration costs without spawning extra lane threads on shared hosting.
export function hash(password: string) {
  return encode(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
    outputLen: 32,
  });
}

// Existing hashes carry their own parameters, including parallelism.
export { verify };
