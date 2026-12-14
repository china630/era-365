/** Shared sample id across Lövhə, Gələnlər and Uyğunsuz. */

export function matchesSampleFocus(sampleKey: string | null | undefined, focus: string | null): boolean {
  if (!focus) return true;
  return (sampleKey || "").trim() === focus.trim();
}
