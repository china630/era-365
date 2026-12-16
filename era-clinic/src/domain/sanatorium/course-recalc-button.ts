/** Card «recalculate this course» — OPEN episode and platform super-admin only. */
export function showCourseRecalcButton(
  episodeStatus: string | null | undefined,
  isPlatformSuperAdmin: boolean,
): boolean {
  return episodeStatus === "OPEN" && isPlatformSuperAdmin === true;
}
