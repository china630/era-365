/** CP commercial F&B outlet ops codes (FNB- prefix stripped). */
export function normalizeOpsOutletCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  return trimmed.startsWith("FNB-") ? trimmed.slice(4) : trimmed;
}

export function outletIsCpLinked(
  outlet: { code: string; commercialRegistryCode: string | null },
  registryOpsCodes: ReadonlySet<string>,
): boolean {
  if (outlet.commercialRegistryCode?.trim()) return true;
  return registryOpsCodes.has(normalizeOpsOutletCode(outlet.code));
}

export function outletIsFnbOnly(
  outlet: { code: string; commercialRegistryCode: string | null },
  registryOpsCodes: ReadonlySet<string>,
): boolean {
  return !outletIsCpLinked(outlet, registryOpsCodes);
}