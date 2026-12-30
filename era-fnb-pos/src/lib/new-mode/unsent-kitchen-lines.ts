/** Lines not yet fired to kitchen (excludes VOID), same rule as ElektraPos leave flow. */
export function unsentKitchenLineCount(
  lines: ReadonlyArray<{ kitchenStatus?: string | null }> | undefined,
): number {
  const live = (lines ?? []).filter((line) => line.kitchenStatus !== "VOID");
  return live.filter((line) => !line.kitchenStatus || line.kitchenStatus === "NEW").length;
}