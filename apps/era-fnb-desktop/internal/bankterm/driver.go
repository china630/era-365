// Package bankterm is the bank-terminal driver surface for the F&B desktop.
// ECR and SmartPOS protocols are not invented here: those modes stay NOT_IMPLEMENTED
// until a later command names the bank documentation.
package bankterm

import (
	"context"
	"errors"
	"sync/atomic"
)

// ErrNotImplemented is returned by ECR_DIRECT and SMARTPOS stubs.
var ErrNotImplemented = errors.New("NOT_IMPLEMENTED")

// Mode values come from policy fiscal.cashlessEntryMode. Existing names stay.
const (
	ModeManual         = "MANUAL_TENDER"
	ModeTerminalLinked = "TERMINAL_LINKED"
	ModeECRDirect      = "ECR_DIRECT"
	ModeSmartPOS       = "SMARTPOS"
)

// Result is a terminal outcome. It never carries a card number.
type Result struct {
	Approved bool
	RRN      string
	AuthCode string
}

// BankTerminalDriver talks to a guest bank terminal.
type BankTerminalDriver interface {
	Purchase(ctx context.Context, amountAzn float64) (Result, error)
	Refund(ctx context.Context, amountAzn float64) (Result, error)
	Cancel(ctx context.Context) error
	Status(ctx context.Context) (string, error)
}

// Spy counts forbidden bank-authorize calls. Production code never increments it.
type Spy struct {
	AuthorizeCalls atomic.Int32
}

// Authorize is the forbidden path. Callers must not use it for an external terminal.
func (s *Spy) Authorize() {
	if s != nil {
		s.AuthorizeCalls.Add(1)
	}
}

// StubDriver refuses every operation with NOT_IMPLEMENTED.
type StubDriver struct {
	Mode string
}

// Purchase refuses the stub mode.
func (StubDriver) Purchase(context.Context, float64) (Result, error) {
	return Result{}, ErrNotImplemented
}

// Refund refuses the stub mode.
func (StubDriver) Refund(context.Context, float64) (Result, error) {
	return Result{}, ErrNotImplemented
}

// Cancel refuses the stub mode.
func (StubDriver) Cancel(context.Context) error { return ErrNotImplemented }

// Status reports that the stub is not implemented.
func (d StubDriver) Status(context.Context) (string, error) {
	if d.Mode == "" {
		return "NOT_IMPLEMENTED", ErrNotImplemented
	}
	return d.Mode + ":NOT_IMPLEMENTED", ErrNotImplemented
}

// Resolve returns a driver for the cashless mode. Manual and terminal-linked
// modes do not talk to a bank driver: the cashier confirms the external terminal.
func Resolve(mode string) BankTerminalDriver {
	switch mode {
	case ModeECRDirect, ModeSmartPOS:
		return StubDriver{Mode: mode}
	default:
		return nil
	}
}

// CardCapture is the desktop decision for one card tender.
type CardCapture struct {
	UseManual   bool
	OfferManual bool
	Err         error
}

// CaptureCard decides how a card tender is taken. The bank-authorize API is never called.
func CaptureCard(ctx context.Context, mode string, amount float64, spy *Spy) CardCapture {
	_ = spy
	switch mode {
	case ModeECRDirect, ModeSmartPOS:
		drv := Resolve(mode)
		_, err := drv.Purchase(ctx, amount)
		return CardCapture{OfferManual: true, Err: err}
	case ModeTerminalLinked:
		// Kit / cash register owns the bank conversation. TODO(verify) lives in the kit.
		return CardCapture{UseManual: true}
	default:
		return CardCapture{UseManual: true}
	}
}
