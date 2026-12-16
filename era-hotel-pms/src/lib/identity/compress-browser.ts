const MAX = 5 * 1024 * 1024;

/** Browser-side JPEG shrink so the stored scan stays readable and under 5 MB. */
export async function compressBrowserScan(blob: Blob): Promise<Blob> {
  if (blob.type === "application/pdf") {
    throw new Error("PDF_NEEDS_IMAGE");
  }
  const bitmap = await createImageBitmap(blob);
  let width = bitmap.width;
  let height = bitmap.height;
  let quality = 0.85;
  try {
    for (let step = 0; step < 6; step += 1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("SCAN_CANVAS");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const out = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((next) => resolve(next), "image/jpeg", quality);
      });
      if (out && out.size > 0 && out.size <= MAX) return out;
      quality = Math.max(0.35, quality - 0.12);
      width = Math.round(width * 0.85);
      height = Math.round(height * 0.85);
    }
  } finally {
    bitmap.close();
  }
  throw new Error("SCAN_TOO_LARGE");
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}
