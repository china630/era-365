import { promises as fs } from "node:fs";
import path from "node:path";

export type IdentityObjectStore = {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
};

function safeKey(key: string): string {
  const safe = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!safe.startsWith("mdm/identity-documents/") || safe.includes("..")) {
    throw new Error("SCAN_KEY");
  }
  return safe;
}

export function identityStoreRoot(): string {
  const override = process.env.MDM_DOCUMENT_LOCAL_ROOT?.trim();
  if (override) return override;
  const data = process.env.HOTEL_DATA_DIR?.trim() || path.join(process.cwd(), "data");
  return path.join(data, "object-store");
}

export function createLocalIdentityStore(root = identityStoreRoot()): IdentityObjectStore {
  return {
    async put(key, body) {
      const full = path.join(root, safeKey(key));
      await fs.mkdir(path.dirname(full), { recursive: true });
      await fs.writeFile(full, body);
    },
    async get(key) {
      return fs.readFile(path.join(root, safeKey(key)));
    },
  };
}

/**
 * Local files by default. When STORAGE_DRIVER=s3, use @era/storage (separate bucket via
 * MDM_DOCUMENT_S3_BUCKET, otherwise S3_BUCKET) and the mdm/identity-documents/ prefix.
 */
export async function createIdentityObjectStore(): Promise<IdentityObjectStore> {
  const driver = (process.env.STORAGE_DRIVER ?? "local").toLowerCase();
  if (driver !== "s3") return createLocalIdentityStore();
  const load = new Function("specifier", "return import(specifier)") as (
    specifier: string,
  ) => Promise<{
    createStorageService: (config: Record<string, string | undefined>) => {
      putObject: (key: string, body: Buffer, options?: { contentType?: string }) => Promise<unknown>;
      getObject: (key: string) => Promise<Buffer>;
    };
  }>;
  const storage = await load("@era/storage");
  const bucket = process.env.MDM_DOCUMENT_S3_BUCKET?.trim() || process.env.S3_BUCKET?.trim() || "";
  const remote = storage.createStorageService({
    STORAGE_DRIVER: "s3",
    S3_BUCKET: bucket,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_REGION: process.env.S3_REGION,
    S3_PUBLIC_BASE_URL: process.env.S3_PUBLIC_BASE_URL,
  });
  return {
    async put(key, body, contentType) {
      await remote.putObject(safeKey(key), body, { contentType });
    },
    async get(key) {
      return remote.getObject(safeKey(key));
    },
  };
}
