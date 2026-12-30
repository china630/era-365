package app

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"era/fnb-desktop/internal/config"
)

func TestRestartLoadsPersistedConnectionAndStaffSession(t *testing.T) {
	sessionCalls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/v1/connector/resolve":
			_, _ = w.Write([]byte(`{"baseUrl":"` + "http://" + r.Host + `"}`))
		case "/api/fnb/desktop/v1/policy":
			_, _ = w.Write([]byte(`{"apiVersion":"1","minClientVersion":"0.1.0","fiscalRoute":"NOT_CONFIGURED","profile":"CASHIER","outletName":"Cafe","printers":[],"switches":{}}`))
		case "/api/fnb/desktop/v1/catalog":
			_, _ = w.Write([]byte(`{"categories":[],"halls":[]}`))
		case "/api/fnb/desktop/v1/heartbeat":
			_, _ = w.Write([]byte(`{"ok":true}`))
		case "/api/fnb/desktop/v1/staff/session":
			sessionCalls++
			_, _ = w.Write([]byte(`{"user":{"fullName":"Ali","role":"FB_WAITER","permissions":["api:tickets.open"]}}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	root := t.TempDir()
	settingsPath := filepath.Join(root, "settings.yaml")
	cfg := config.Default()
	cfg.ControlPlaneURL = srv.URL
	if err := config.Save(settingsPath, cfg); err != nil {
		t.Fatal(err)
	}

	first, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client(), NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	if err := first.ConnectOrg(context.Background(), "org1"); err != nil {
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
	first.mu.Unlock()
	first.Close()

	second, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client(), NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	defer second.Close()

	for i := 0; i < 80; i++ {
		if second.StaffName() == "Ali" && second.Snapshot().BaseURL != "" {
			break
		}
		if i == 0 {
			second.bootstrapAfterOpen(context.Background())
		}
		if i < 79 {
			time.Sleep(50 * time.Millisecond)
		}
	}
	if second.Snapshot().BaseURL == "" {
		t.Fatal("expected persisted base URL after reopen")
	}
	if second.StaffName() != "Ali" {
		t.Fatalf("staff name %q sessionCalls=%d", second.StaffName(), sessionCalls)
	}
	if sessionCalls == 0 {
		t.Fatal("expected session validation against server")
	}
	raw, _, ok, err := second.cache.Get(cacheKeyDeviceConnection)
	if err != nil || !ok {
		t.Fatal(err)
	}
	var conn persistedConnection
	_ = json.Unmarshal([]byte(raw), &conn)
	if conn.BaseURL == "" || conn.OrgCode != "org1" {
		t.Fatalf("conn %+v", conn)
	}
}