package app

import (
	"context"
	"encoding/base64"
	"errors"
	"io"
	"net"
	"testing"
	"time"

	shellprint "era/desktop-shell/print"
)

func TestRelayPrintOutcome_printerNotFound(t *testing.T) {
	svc := openFloorService(t, &shellprint.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, "127.0.0.1", 1)
	got := svc.relayPrintOutcome(context.Background(), RelayJob{
		ClientPrintJobID: "pj-missing",
		PrinterID:        "no-such-printer",
		PayloadB64:       base64.StdEncoding.EncodeToString([]byte{0x1b}),
	})
	if got != relayOutcomeUnknown {
		t.Fatalf("printer_not_found: got %q", got)
	}
}

func TestRelayPrintOutcome_emptyPayload(t *testing.T) {
	svc := openFloorService(t, &shellprint.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, "127.0.0.1", 1)
	got := svc.relayPrintOutcome(context.Background(), RelayJob{
		ClientPrintJobID: "pj-empty",
		PrinterID:        "kit1",
		PayloadB64:       base64.StdEncoding.EncodeToString([]byte{}),
	})
	if got != relayOutcomeUnknown {
		t.Fatalf("empty payload: got %q", got)
	}
}

func TestRelayPrintOutcome_tcpUnreachableBeforeSend(t *testing.T) {
	svc := openFloorService(t, &shellprint.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, "127.0.0.1", 1)
	got := svc.relayPrintOutcome(context.Background(), RelayJob{
		ClientPrintJobID: "pj-dial",
		PrinterID:        "kit1",
		PayloadB64:       base64.StdEncoding.EncodeToString([]byte{0x1b, 'X'}),
	})
	if got != relayOutcomePrinterUnreachable {
		t.Fatalf("dial fail: got %q want %q", got, relayOutcomePrinterUnreachable)
	}
}

func TestRelayPrintOutcome_spoolerFailureUnknown(t *testing.T) {
	spool := &shellprint.FakeSpooler{Printers: []string{"Kitchen"}, FailWith: errors.New("spool down")}
	svc := openFloorService(t, spool)
	svc.policy.Printers = []PrinterView{
		{ID: "kit1", Name: "Kitchen", Kind: "USB", WidthMm: 80, CodePage: "CP857", Status: "ready"},
	}
	got := svc.relayPrintOutcome(context.Background(), RelayJob{
		ClientPrintJobID: "pj-spool",
		PrinterID:        "kit1",
		PayloadB64:       base64.StdEncoding.EncodeToString([]byte{0x1b}),
	})
	if got != relayOutcomeUnknown {
		t.Fatalf("spooler fail: got %q", got)
	}
}

func TestRelayPrintOutcome_tcpUnknownAfterPartialSend(t *testing.T) {
	svc := openFloorService(t, &shellprint.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, "127.0.0.1", 1)
	host, port := "127.0.0.1", 1
	svc.policy.Printers[1].Host = host
	svc.policy.Printers[1].Port = port
	drv := &shellprint.TCPDriver{
		Address: net.JoinHostPort(host, "9"),
		Dial: func(ctx context.Context, address string) (net.Conn, error) {
			return &partialConn{}, nil
		},
	}
	// Bypass acceptRelayPrint driver selection: inject failure via hub
	_, err := svc.printHub.Queue("kit1").Submit(context.Background(), "pj-partial", []byte{1, 2, 3}, drv)
	if err == nil {
		t.Fatal("expected partial write error")
	}
	submitted, _ := svc.printHub.Queue("kit1").Get("pj-partial")
	got := ClassifyRelayPrintFailure(err, submitted, false, false)
	if got != relayOutcomeUnknown {
		t.Fatalf("partial send: got %q", got)
	}
}

type partialConn struct{}

func (partialConn) Read([]byte) (int, error)              { return 0, io.EOF }
func (partialConn) Write(b []byte) (int, error)           { return 1, shellprint.ErrUnknown }
func (partialConn) Close() error                          { return nil }
func (partialConn) LocalAddr() net.Addr                   { return &net.TCPAddr{} }
func (partialConn) RemoteAddr() net.Addr                  { return &net.TCPAddr{} }
func (partialConn) SetDeadline(time.Time) error           { return nil }
func (partialConn) SetReadDeadline(time.Time) error     { return nil }
func (partialConn) SetWriteDeadline(time.Time) error    { return nil }

func TestClassifyRelayPrintFailure_unit(t *testing.T) {
	dialErr := &net.OpError{Op: "dial", Err: errors.New("refused")}
	if ClassifyRelayPrintFailure(dialErr, shellprint.Job{Status: shellprint.StatusError}, false, false) != relayOutcomePrinterUnreachable {
		t.Fatal("dial")
	}
	if ClassifyRelayPrintFailure(shellprint.ErrUnknown, shellprint.Job{Status: shellprint.StatusUnknown}, false, false) != relayOutcomeUnknown {
		t.Fatal("unknown")
	}
	if ClassifyRelayPrintFailure(errors.New("spool"), shellprint.Job{Status: shellprint.StatusError}, false, true) != relayOutcomeUnknown {
		t.Fatal("spooler")
	}
}