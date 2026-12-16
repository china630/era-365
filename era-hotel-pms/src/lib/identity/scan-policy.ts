/** Passport/visa scans for the migration portal: JPEG or WebP, at most 5 MB. */

export const SCAN_MAX_BYTES = 5 * 1024 * 1024;
export const MDM_IDENTITY_SCAN_PREFIX = "mdm/identity-documents/";

export const SCAN_CONTENT_TYPES = ["image/jpeg", "image/webp"] as const;
export type ScanContentType = (typeof SCAN_CONTENT_TYPES)[number];

export class ScanPolicyError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ScanPolicyError";
    this.code = code;
  }
}

export type ScanBytes = {
  bytes: Buffer;
  contentType: string;
};

export type PreparedScan = {
  bytes: Buffer;
  contentType: ScanContentType;
  byteSize: number;
};

export type ScanEncoder = (
  bytes: Buffer,
  contentType: string,
  quality: number,
) => Promise<{ bytes: Buffer; contentType: ScanContentType } | null>;

const QUALITY_STEPS = [0.85, 0.7, 0.55, 0.4, 0.25];

export function isPdfContent(contentType: string, fileName?: string): boolean {
  const type = contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (type === "application/pdf") return true;
  return (fileName ?? "").toLowerCase().endsWith(".pdf");
}

export function normalizeScanContentType(contentType: string): string {
  return contentType.toLowerCase().split(";")[0]?.trim() ?? "";
}

export function assertStoredScan(input: {
  storageKey: string;
  contentType: string;
  byteSize: number;
}): void {
  if (!input.storageKey.startsWith(MDM_IDENTITY_SCAN_PREFIX)) {
    throw new ScanPolicyError("SCAN_KEY", "Scan key must live in the MDM document store");
  }
  if (input.byteSize <= 0 || input.byteSize > SCAN_MAX_BYTES) {
    throw new ScanPolicyError("SCAN_TOO_LARGE", "Scan must be between 1 byte and 5 MB");
  }
  const type = normalizeScanContentType(input.contentType);
  if (type !== "image/jpeg" && type !== "image/webp") {
    throw new ScanPolicyError("SCAN_TYPE", "Portal accepts image/jpeg or image/webp only");
  }
}

/**
 * Shrink a scan until it fits the portal limit.
 * PDF is refused: the caller converts pages to images first.
 * `encode` returns null when it cannot transcode (no image library).
 */
export async function prepareIdentityScan(
  input: ScanBytes & { fileName?: string },
  encode: ScanEncoder,
): Promise<PreparedScan> {
  if (!input.bytes.length) {
    throw new ScanPolicyError("SCAN_EMPTY", "Scan is empty");
  }
  if (isPdfContent(input.contentType, input.fileName)) {
    throw new ScanPolicyError(
      "PDF_NEEDS_IMAGE",
      "The portal accepts images only. Convert the PDF page to JPEG or WebP.",
    );
  }
  const type = normalizeScanContentType(input.contentType);
  if (!type.startsWith("image/")) {
    throw new ScanPolicyError("SCAN_TYPE", "Scan must be an image");
  }
  if (
    (type === "image/jpeg" || type === "image/webp") &&
    input.bytes.length <= SCAN_MAX_BYTES
  ) {
    return {
      bytes: input.bytes,
      contentType: type,
      byteSize: input.bytes.length,
    };
  }
  for (const quality of QUALITY_STEPS) {
    const next = await encode(input.bytes, type, quality);
    if (!next) break;
    if (next.bytes.length > 0 && next.bytes.length <= SCAN_MAX_BYTES) {
      return {
        bytes: next.bytes,
        contentType: next.contentType,
        byteSize: next.bytes.length,
      };
    }
  }
  throw new ScanPolicyError("SCAN_TOO_LARGE", "Scan stays above 5 MB after compression");
}

export function identityScanKey(parts: {
  organizationId: string;
  personOrGuestId: string;
  scanId: string;
  contentType: ScanContentType;
}): string {
  const ext = parts.contentType === "image/webp" ? "webp" : "jpg";
  const org = parts.organizationId.replace(/[^a-zA-Z0-9_-]/g, "");
  const owner = parts.personOrGuestId.replace(/[^a-zA-Z0-9_-]/g, "");
  const id = parts.scanId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `${MDM_IDENTITY_SCAN_PREFIX}${org}/${owner}/${id}.${ext}`;
}
