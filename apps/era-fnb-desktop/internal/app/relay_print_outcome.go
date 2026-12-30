package app

import (
	"context"
	"errors"
	"net"
	"syscall"

	shellprint "era/desktop-shell/print"
)

const (
	relayOutcomePrinted            = "printed"
	relayOutcomePrinterUnreachable = "printer_unreachable"
	relayOutcomeUnknown            = "print_outcome_unknown"
)

// ClassifyRelayPrintFailure maps a failed relay print to a stable server code (§23.3.8).
// Connection failure before bytes are sent → printer_unreachable; after send → print_outcome_unknown.
func ClassifyRelayPrintFailure(err error, submitted shellprint.Job) string {
	if err == nil {
		return relayOutcomePrinted
	}
	if errors.Is(err, shellprint.ErrUnknown) || submitted.Status == shellprint.StatusUnknown {
		return relayOutcomeUnknown
	}
	if submitted.Status == shellprint.StatusError {
		return relayOutcomePrinterUnreachable
	}
	var opErr *net.OpError
	if errors.As(err, &opErr) {
		return relayOutcomePrinterUnreachable
	}
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return relayOutcomePrinterUnreachable
	}
	if errors.Is(err, syscall.ECONNREFUSED) || errors.Is(err, syscall.ETIMEDOUT) || errors.Is(err, syscall.EHOSTUNREACH) {
		return relayOutcomePrinterUnreachable
	}
	return relayOutcomeUnknown
}