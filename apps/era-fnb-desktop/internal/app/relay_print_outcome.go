package app

import (
	"errors"

	shellprint "era/desktop-shell/print"
)

const (
	relayOutcomePrinted            = "printed"
	relayOutcomePrinterUnreachable = "printer_unreachable"
	relayOutcomeUnknown            = "print_outcome_unknown"
)

// ClassifyRelayPrintFailure is used by tests; production path uses acceptRelayPrint + relayPrintOutcome.
func ClassifyRelayPrintFailure(err error, submitted shellprint.Job, sentAny bool, spoolerDriver bool) string {
	if err == nil {
		return relayOutcomePrinted
	}
	if errors.Is(err, ErrRelayOutcomeUnknown) {
		return relayOutcomeUnknown
	}
	if errors.Is(err, ErrRelayPrinterUnreachable) {
		return relayOutcomePrinterUnreachable
	}
	if sentAny || errors.Is(err, shellprint.ErrUnknown) || submitted.Status == shellprint.StatusUnknown {
		return relayOutcomeUnknown
	}
	if spoolerDriver || errors.Is(err, shellprint.ErrNotImplemented) {
		return relayOutcomeUnknown
	}
	if submitted.Status == shellprint.StatusError {
		return relayOutcomePrinterUnreachable
	}
	return relayOutcomeUnknown
}