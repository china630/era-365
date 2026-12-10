/** One day. A larger gap means the analyzer clock is not usable as the result time. */
export const INSTRUMENT_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000;

export type ResolvedInstrumentTime = {
  /** Time stored as LabRawResult.observedAt. */
  observedAt: Date;
  /**
   * Analyzer clock kept for reference when it was replaced.
   * Null when the instrument time is missing or within one day of connector receipt.
   */
  deviceObservedAt: string | null;
};

function validDate(value: Date | null | undefined): Date | null {
  if (!value || Number.isNaN(value.getTime())) return null;
  return value;
}

/**
 * Compare the analyzer clock with the moment the connector received the frame.
 * When they differ by more than a day, the stored observation time is the
 * connector receipt time. Applies to every instrument, not a single model.
 * A missing instrument time already falls back to connector receipt.
 */
export function resolveInstrumentObservedAt(params: {
  instrumentAt: Date | null | undefined;
  connectorReceivedAt: Date;
}): ResolvedInstrumentTime {
  const received = validDate(params.connectorReceivedAt) ?? params.connectorReceivedAt;
  const instrument = validDate(params.instrumentAt);
  if (!instrument || !validDate(received)) {
    return { observedAt: received, deviceObservedAt: null };
  }
  const delta = Math.abs(instrument.getTime() - received.getTime());
  if (delta > INSTRUMENT_CLOCK_SKEW_MS) {
    return { observedAt: received, deviceObservedAt: instrument.toISOString() };
  }
  return { observedAt: instrument, deviceObservedAt: null };
}

/** JSON stored in LabRawResult.rawFrame when the analyzer clock is kept aside. */
export function deviceObservedAtRawFrame(deviceObservedAt: string): string {
  return JSON.stringify({ deviceObservedAt });
}
