export function mergeRelayPayload(
  meta: Record<string, unknown>,
  payloadB64: string,
  printerId: string,
  structured?: {
    kitchenRenderV1?: unknown;
    precheckRenderV1?: unknown;
  },
): Record<string, unknown> {
  return {
    ...meta,
    payloadB64,
    printerId,
    ...(structured?.kitchenRenderV1 ? { kitchenRenderV1: structured.kitchenRenderV1 } : {}),
    ...(structured?.precheckRenderV1 ? { precheckRenderV1: structured.precheckRenderV1 } : {}),
  };
}