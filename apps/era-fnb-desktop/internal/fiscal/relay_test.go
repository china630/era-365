package fiscal

import (
	"context"
	"errors"
	"testing"
)

func TestStub(t *testing.T) {
	var relay LocalFiscalRelay = NotImplementedRelay{}
	err := relay.Relay(context.Background(), []byte("{}"))
	if !errors.Is(err, ErrNotImplemented) {
		t.Fatal(err)
	}
}
