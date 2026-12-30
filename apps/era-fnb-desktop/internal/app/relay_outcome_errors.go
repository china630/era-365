package app

import "errors"

var (
	// ErrRelayPrinterUnreachable: TCP connect failed before any job bytes were sent (auto-retry eligible).
	ErrRelayPrinterUnreachable = errors.New("relay_printer_unreachable")
	// ErrRelayOutcomeUnknown: bytes may have printed, or failure must stay manual-only.
	ErrRelayOutcomeUnknown = errors.New("relay_outcome_unknown")
)