package app

import (
	"errors"
	"net"
	"testing"

	shellprint "era/desktop-shell/print"
)

func TestClassifyRelayPrintFailure_unreachableBeforeSend(t *testing.T) {
	dialErr := &net.OpError{Op: "dial", Err: errors.New("connection refused")}
	got := ClassifyRelayPrintFailure(dialErr, shellprint.Job{Status: shellprint.StatusError})
	if got != relayOutcomePrinterUnreachable {
		t.Fatalf("dial err: got %q want %q", got, relayOutcomePrinterUnreachable)
	}
}

func TestClassifyRelayPrintFailure_unknownAfterPartialSend(t *testing.T) {
	got := ClassifyRelayPrintFailure(shellprint.ErrUnknown, shellprint.Job{Status: shellprint.StatusUnknown})
	if got != relayOutcomeUnknown {
		t.Fatalf("partial send: got %q want %q", got, relayOutcomeUnknown)
	}
}

func TestClassifyRelayPrintFailure_spoolErrorBeforeDone(t *testing.T) {
	got := ClassifyRelayPrintFailure(errors.New("spool down"), shellprint.Job{Status: shellprint.StatusError})
	if got != relayOutcomePrinterUnreachable {
		t.Fatalf("spool: got %q want %q", got, relayOutcomePrinterUnreachable)
	}
}

func TestClassifyRelayPrintFailure_printed(t *testing.T) {
	got := ClassifyRelayPrintFailure(nil, shellprint.Job{Status: shellprint.StatusDone})
	if got != relayOutcomePrinted {
		t.Fatalf("success: got %q", got)
	}
}