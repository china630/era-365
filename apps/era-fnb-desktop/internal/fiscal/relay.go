// Package fiscal keeps the local cash-register relay as a stub.
// Q2 (2026-12-06): fiscalisation stays on the server until a later command.
package fiscal

import (
	"context"
	"errors"
)

// ErrNotImplemented is returned by the stub relay.
var ErrNotImplemented = errors.New("NOT_IMPLEMENTED")

// LocalFiscalRelay would forward a kit payload to a LAN cash register.
type LocalFiscalRelay interface {
	Relay(ctx context.Context, payload []byte) error
}

// NotImplementedRelay is the milestone 2.0 stub.
type NotImplementedRelay struct{}

// Relay refuses every payload.
func (NotImplementedRelay) Relay(context.Context, []byte) error { return ErrNotImplemented }
