package app

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"era/desktop-shell/print"
	"era/desktop-shell/update"
)

func shiftService(t *testing.T, handler http.HandlerFunc) *Service {
	t.Helper()
	root := t.TempDir()
	settings := filepath.Join(root, "settings.yaml")
	if err := os.WriteFile(settings, []byte("language: az\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	svc, err := Open(Options{Root: root, Settings: settings, HTTP: srv.Client(), Spool: &print.FakeSpooler{}, NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.Close)
	svc.baseURL = srv.URL
	svc.permissions = []string{"api:shifts.open", "api:shifts.close", "screen:sales"}
	svc.profile = "MANAGER"
	svc.localPrinter = "Adisyon"
	svc.localWidth = 80
	dev, _ := svc.secrets.Load()
	dev.Token = "device-token"
	dev.StaffToken = "staff-token"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	return svc
}

func TestCloseShiftBlockedByOutbox(t *testing.T) {
	svc := shiftService(t, func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "OPEN"})
	})
	if _, err := svc.out.Enqueue("op-1", "ticket.open", `{}`, svc.now()); err != nil {
		t.Fatal(err)
	}
	_, err := svc.CloseCashShift(context.Background(), 10)
	if err == nil || err.Error() != "outbox_pending" {
		t.Fatalf("got %v", err)
	}
}

func TestXReportOfflineBlocked(t *testing.T) {
	svc := shiftService(t, func(w http.ResponseWriter, r *http.Request) {})
	svc.offline = true
	_, err := svc.PrintXReport(context.Background(), false)
	if err == nil || err.Error() != "offline" {
		t.Fatalf("got %v", err)
	}
}

func TestUpdateCheckRejectsMissingSignature(t *testing.T) {
	svc := shiftService(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/fnb/desktop/v1/update-manifest" {
			http.NotFound(w, r)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"available": true, "version": "0.2.1", "sha256": "abc", "signature": "", "url": "https://example.test/pkg",
		})
	})
	pub, _, err := ed25519.GenerateKey(nil)
	if err != nil {
		t.Fatal(err)
	}
	svc.policy.UpdatePublicKey = base64.StdEncoding.EncodeToString(pub)
	view, err := svc.CheckForUpdates(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if view.Available || view.Error != "bad_signature" {
		t.Fatalf("%+v", view)
	}
}

func TestUpdateCheckAcceptsSignedNewerManifest(t *testing.T) {
	_, priv, err := ed25519.GenerateKey(nil)
	if err != nil {
		t.Fatal(err)
	}
	pub := priv.Public().(ed25519.PublicKey)
	sum := update.SumHex([]byte("pkg"))
	sig := base64.StdEncoding.EncodeToString(ed25519.Sign(priv, []byte(sum+"|0.2.1")))
	svc := shiftService(t, func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"available": true, "version": "0.2.1", "sha256": sum, "signature": sig, "url": "https://example.test/pkg",
		})
	})
	svc.policy.UpdatePublicKey = base64.StdEncoding.EncodeToString(pub)
	view, err := svc.CheckForUpdates(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if !view.Available || view.Version != "0.2.1" {
		t.Fatalf("%+v", view)
	}
}

func TestDayCloseRequiresManager(t *testing.T) {
	svc := shiftService(t, func(w http.ResponseWriter, r *http.Request) {})
	svc.profile = "CASHIER"
	_, err := svc.SaveDayClose(context.Background(), `{}`, false)
	if err == nil || err.Error() != "manager_required" {
		t.Fatalf("got %v", err)
	}
}

func TestReconcileModeComesFromPolicySwitch(t *testing.T) {
	svc := shiftService(t, func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "NONE", "reconcileMode": "PER_SLIP"})
	})
	svc.policy.Switches = map[string]string{"payments.bankSlipReconcileMode": "PER_SLIP"}
	view, err := svc.GetShift(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if view.ReconcileMode != "PER_SLIP" {
		t.Fatalf("mode %s", view.ReconcileMode)
	}
}
