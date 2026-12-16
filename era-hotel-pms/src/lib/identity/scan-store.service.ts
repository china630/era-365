import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  identityScanKey,
  prepareIdentityScan,
  type ScanEncoder,
} from "@/lib/identity/scan-policy";
import { createIdentityObjectStore } from "@/lib/identity/object-store";
import { resolveMdmInternalServiceToken, resolveOrchestratorBaseUrl } from "@era/satellite-kit";

export type IncomingScanPage = {
  contentType: string;
  base64: string;
  fileName?: string;
  role?: "PAGE" | "VISA";
  pageIndex?: number;
};

type SharpFile = {
  rotate: () => {
    jpeg: (options: { quality: number }) => { toBuffer: () => Promise<Buffer> };
    webp: (options: { quality: number }) => { toBuffer: () => Promise<Buffer> };
  };
};

async function sharpEncoder(
  bytes: Buffer,
  _contentType: string,
  quality: number,
): Promise<{ bytes: Buffer; contentType: "image/jpeg" | "image/webp" } | null> {
  try {
    const load = new Function("specifier", "return import(specifier)") as (
      specifier: string,
    ) => Promise<{ default: (input: Buffer) => SharpFile }>;
    const sharpMod = await load("sharp");
    const q = Math.max(20, Math.round(quality * 100));
    const pipeline = sharpMod.default(bytes).rotate();
    const useWebp = quality < 0.45;
    const out = useWebp
      ? await pipeline.webp({ quality: q }).toBuffer()
      : await pipeline.jpeg({ quality: q }).toBuffer();
    return { bytes: out, contentType: useWebp ? "image/webp" : "image/jpeg" };
  } catch {
    return null;
  }
}

export async function saveGuestDocumentScans(input: {
  organizationId: string;
  guestId: string;
  globalPersonId?: string | null;
  pages: IncomingScanPage[];
  encode?: ScanEncoder;
}) {
  const guest = await prisma.guest.findFirst({
    where: { id: input.guestId },
    select: { id: true, globalPersonId: true },
  });
  if (!guest) throw Object.assign(new Error("Guest not found"), { status: 404 });
  const store = await createIdentityObjectStore();
  const encode = input.encode ?? sharpEncoder;
  const saved = [];
  for (const page of input.pages) {
    const raw = Buffer.from(page.base64, "base64");
    const prepared = await prepareIdentityScan(
      { bytes: raw, contentType: page.contentType, fileName: page.fileName },
      encode,
    );
    const scanId = randomUUID();
    const personOrGuest = guest.globalPersonId || input.globalPersonId || guest.id;
    const storageKey = identityScanKey({
      organizationId: input.organizationId,
      personOrGuestId: personOrGuest,
      scanId,
      contentType: prepared.contentType,
    });
    await store.put(storageKey, prepared.bytes, prepared.contentType);
    const sha256 = createHash("sha256").update(prepared.bytes).digest("hex");
    const role = page.role === "VISA" ? "VISA" : "PAGE";
    const row = await prisma.guestDocumentScan.create({
      data: {
        id: scanId,
        guestId: guest.id,
        globalPersonId: guest.globalPersonId,
        pageIndex: page.pageIndex ?? 0,
        role,
        storageKey,
        contentType: prepared.contentType,
        byteSize: prepared.byteSize,
        sha256,
      },
    });
    const mdmDocumentId = await syncScanToMdm({
      organizationId: input.organizationId,
      globalPersonId: guest.globalPersonId,
      storageKey,
      contentType: prepared.contentType,
      byteSize: prepared.byteSize,
      sha256,
      pageIndex: row.pageIndex,
      role,
    });
    if (mdmDocumentId) {
      await prisma.guestDocumentScan.update({
        where: { id: row.id },
        data: { mdmDocumentId },
      });
    }
    saved.push({
      id: row.id,
      pageIndex: row.pageIndex,
      role,
      storageKey,
      contentType: prepared.contentType,
      byteSize: prepared.byteSize,
      mdmDocumentId,
    });
  }
  return saved;
}

export async function listGuestDocumentScans(guestId: string) {
  const rows = await prisma.guestDocumentScan.findMany({
    where: { guestId },
    orderBy: [{ role: "asc" }, { pageIndex: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    pageIndex: row.pageIndex,
    role: row.role,
    storageKey: row.storageKey,
    contentType: row.contentType,
    byteSize: row.byteSize,
    sha256: row.sha256,
    globalPersonId: row.globalPersonId,
    mdmDocumentId: row.mdmDocumentId,
    createdAt: row.createdAt,
  }));
}

async function syncScanToMdm(input: {
  organizationId: string;
  globalPersonId: string | null;
  storageKey: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  pageIndex: number;
  role: string;
}): Promise<string | null> {
  if (!input.globalPersonId) return null;
  const token = resolveMdmInternalServiceToken();
  if (!token) return null;
  const base = resolveOrchestratorBaseUrl({ fallback: "http://127.0.0.1:4100" }).replace(/\/$/, "");
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "x-service-token": token,
  };
  const org = encodeURIComponent(input.organizationId);
  try {
    const upsert = await fetch(
      `${base}/internal/v1/mdm/persons/${input.globalPersonId}/identity-documents/ensure?organizationId=${org}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ kind: "PASSPORT" }),
      },
    );
    if (!upsert.ok) return null;
    const body = (await upsert.json()) as { document?: { id?: string } };
    const documentId = body.document?.id;
    if (!documentId) return null;
    await fetch(
      `${base}/internal/v1/mdm/persons/${input.globalPersonId}/identity-documents/${documentId}/scans?organizationId=${org}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          pageIndex: input.pageIndex,
          role: input.role,
          storageKey: input.storageKey,
          contentType: input.contentType,
          byteSize: input.byteSize,
          sha256: input.sha256,
        }),
      },
    );
    return documentId;
  } catch {
    return null;
  }
}
