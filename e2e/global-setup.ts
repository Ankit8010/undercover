import { rm } from "node:fs/promises";
import path from "node:path";

export default async function globalSetup(): Promise<void> {
  await rm(path.resolve("backend", "e2e.db"), { force: true });
}
