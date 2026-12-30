import { accessSync, constants, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export function assertDirWritable(dir: string, label: string): void {
  try {
    accessSync(dir, constants.W_OK);
  } catch {
    throw new Error(
      `${label} is not writable (${dir}). On production, chown to orchestrator uid 1001, e.g. chown -R 1001:1001 data/maintenance traefik/dynamic`,
    );
  }
}

export function atomicWriteFile(path: string, content: string): void {
  const dir = dirname(path);
  assertDirWritable(dir, `Directory for ${path}`);
  const tmp = `${path}.tmp.${process.pid}`;
  writeFileSync(tmp, content, "utf8");
  renameSync(tmp, path);
}