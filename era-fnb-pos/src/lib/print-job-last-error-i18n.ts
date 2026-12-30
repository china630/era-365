/** Maps persisted English `PrintJob.lastError` values to `printQueue.error_*` message keys. */
const ERROR_KEY_BY_LAST_ERROR: Record<string, string> = {
  "Printer relay not configured": "errorPrinterRelayNotConfigured",
  "Precheck printer not configured": "errorPrecheckPrinterNotConfigured",
  "Printer not configured": "errorPrinterNotConfigured",
  "Missing relay payload": "errorMissingRelayPayload",
  print_outcome_unknown: "errorPrintOutcomeUnknown",
  printer_unreachable: "errorPrinterUnreachable",
};

export function printJobLastErrorMessageKey(lastError: string | null | undefined): string | null {
  if (!lastError?.trim()) return null;
  return ERROR_KEY_BY_LAST_ERROR[lastError] ?? "errorUnknown";
}