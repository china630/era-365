import {
  MAX_RELAY_AUTO_RETRY,
  PRINT_ERROR_OUTCOME_UNKNOWN,
  PRINT_ERROR_PRINTER_UNREACHABLE,
  RELAY_AUTO_RETRY_DELAY_MS,
  shouldAutoRetryPrintJob,
} from "@/lib/print-job-relay.service";

describe("relay auto-retry §23.3.8", () => {
  it("only printer_unreachable with due schedule is eligible", () => {
    const past = new Date(Date.now() - 1000);
    expect(
      shouldAutoRetryPrintJob({
        autoRetryCount: 0,
        lastError: PRINT_ERROR_PRINTER_UNREACHABLE,
        nextAutoRetryAt: past,
      }),
    ).toBe(true);
    expect(
      shouldAutoRetryPrintJob({
        autoRetryCount: 0,
        lastError: PRINT_ERROR_OUTCOME_UNKNOWN,
        nextAutoRetryAt: past,
      }),
    ).toBe(false);
    expect(
      shouldAutoRetryPrintJob({
        autoRetryCount: 0,
        lastError: "Printer relay not configured",
        nextAutoRetryAt: past,
      }),
    ).toBe(false);
    expect(
      shouldAutoRetryPrintJob({
        autoRetryCount: MAX_RELAY_AUTO_RETRY,
        lastError: PRINT_ERROR_PRINTER_UNREACHABLE,
        nextAutoRetryAt: past,
      }),
    ).toBe(false);
    expect(
      shouldAutoRetryPrintJob({
        autoRetryCount: 0,
        lastError: PRINT_ERROR_PRINTER_UNREACHABLE,
        nextAutoRetryAt: new Date(Date.now() + RELAY_AUTO_RETRY_DELAY_MS),
      }),
    ).toBe(false);
  });
});