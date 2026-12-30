/** Stable `PrintJob.lastError` codes for §23.3.8 auto-retry (desktop 0.2.0+). */
export const PRINT_ERROR_PRINTER_UNREACHABLE = "printer_unreachable";
export const PRINT_ERROR_OUTCOME_UNKNOWN = "print_outcome_unknown";

const CONFIG_OR_MANUAL_ERRORS = new Set([
  "Printer relay not configured",
  "Precheck printer not configured",
  "Printer not configured",
  "Missing relay payload",
  PRINT_ERROR_OUTCOME_UNKNOWN,
]);

export function isAutoRetryEligibleLastError(lastError: string | null | undefined): boolean {
  return lastError === PRINT_ERROR_PRINTER_UNREACHABLE;
}

export function isConfigurationPrintFailure(lastError: string | null | undefined): boolean {
  if (!lastError) return false;
  return CONFIG_OR_MANUAL_ERRORS.has(lastError);
}