package app

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"era/fnb-desktop/internal/config"
)

func TestRestartRestoresStaffWithDefaultBackground(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/fnb/desktop/v1/policy":
			_, _ = w.Write([]byte(`{"apiVersion":"1","minClientVersion":"0.1.0","fiscalRoute":"NOT_CONFIGURED","profile":"CASHIER","outletName":"Cafe","printers":[]}`))
		case "/api/fnb/desktop/v1/catalog":
			_, _ = w.Write([]byte(`{"categories":[],"halls":[]}`))
		case "/api/fnb/desktop/v1/heartbeat":
			_, _ = w.Write([]byte(`{"ok":true}`))
		case "/api/fnb/desktop/v1/staff/session":
			_, _ = w.Write([]byte(`{"user":{"fullName":"Ali","role":"FB_WAITER","permissions":["api:tickets.open"]}}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	root := t.TempDir()
	settingsPath := filepath.Join(root, "settings.yaml")
	if err := config.Save(settingsPath, config.Default()); err != nil {
		t.Fatal(err)
	}

	first, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client(), NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	first.mu.Lock()
	first.baseURL = srv.URL
	first.orgCode = "org1"
	first.persistConnectionLocked()
	dev, _ := first.secrets.Load()
	dev.Token = "device-token"
	dev.StaffToken = "pin-token"
	dev.Status = "ACTIVE"
	_ = first.secrets.Save(dev)
	first.persistStaffIdentityLocked("Ali", "FB_WAITER", []string{"api:tickets.open"})
	first.mu.Unlock()
	first.Close()

	second, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client()})
	if err != nil {
		t.Fatal(err)
	}
	defer second.Close()

	for i := 0; i < 100; i++ {
		if second.StaffName() == "Ali" && !second.Snapshot().StaffRestorePending {
			return
		}
		time.Sleep(30 * time.Millisecond)
	}
	t.Fatalf("staff %q restorePending=%v", second.StaffName(), second.Snapshot().StaffRestorePending)
}