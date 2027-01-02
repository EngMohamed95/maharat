import { ServiceUnavailableException } from "@nestjs/common";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";

/** Uploads live outside the application folder in production, because deployments replace that folder. */
export function filesDir() {
  const configured = process.env.FILES_DIR?.trim();
  if (configured) return resolve(configured);
  return process.env.NODE_ENV === "production" ? null : resolve(process.cwd(), "../../data/files");
}

export async function folder(name: "uploads" | "recordings") {
  const root = filesDir();
  if (!root) throw new ServiceUnavailableException({ message: "File storage is not configured", code: "NO_STORAGE" });
  const path = join(root, name);
  await mkdir(path, { recursive: true });
  return path;
}
