package bankterm

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStubContract(t *testing.T) {
	ctx := context.Background()
	for _, mode := range []string{ModeECRDirect, ModeSmartPOS} {
		drv := Resolve(mode)
		if drv == nil {
			t.Fatalf("%s driver missing", mode)
		}
		if _, err := drv.Purchase(ctx, 10); !errors.Is(err, ErrNotImplemented) {
			t.Fatalf("purchase %v", err)
		}
		if _, err := drv.Refund(ctx, 10); !errors.Is(err, ErrNotImplemented) {
			t.Fatalf("refund %v", err)
		}
		if err := drv.Cancel(ctx); !errors.Is(err, ErrNotImplemented) {
			t.Fatalf("cancel %v", err)
		}
		if _, err := drv.Status(ctx); !errors.Is(err, ErrNotImplemented) {
			t.Fatalf("status %v", err)
		}
	}
	if Resolve(ModeManual) != nil || Resolve(ModeTerminalLinked) != nil {
		t.Fatal("manual modes must not open a bank driver")
	}
}

func TestCardCaptureDoesNotAuthorize(t *testing.T) {
	spy := &Spy{}
	got := CaptureCard(context.Background(), ModeECRDirect, 20, spy)
	if got.Err == nil || !got.OfferManual || got.UseManual {
		t.Fatalf("%+v", got)
	}
	if spy.AuthorizeCalls.Load() != 0 {
		t.Fatal("bankAuthorize must stay unused")
	}
	manual := CaptureCard(context.Background(), ModeManual, 20, spy)
	if !manual.UseManual || spy.AuthorizeCalls.Load() != 0 {
		t.Fatalf("%+v calls=%d", manual, spy.AuthorizeCalls.Load())
	}
}

func TestSourcesNeverCallBankAuthorize(t *testing.T) {
	root := filepath.Clean(filepath.Join("..", ".."))
	err := filepath.Walk(root, func(path string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() {
			return err
		}
		if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return nil
		}
		raw, readErr := os.ReadFile(path)
		if readErr != nil {
			return readErr
		}
		if strings.Contains(string(raw), "bankAuthorize") {
			t.Errorf("%s mentions bankAuthorize", path)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
