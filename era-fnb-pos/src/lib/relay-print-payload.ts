export function mergeRelayPayload(
  meta: Record<string, unknown>,
  payloadB64: string,
  printerId: string,
): Record<string, unknown> {
  return {
    ...meta,
    payloadB64,
    printerId,
  };
}