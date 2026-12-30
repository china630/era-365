package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"era/fnb-desktop/internal/config"
)

func TestBootstrapValidatesStaffSessionWhenRefreshFails(t *testing.T) {
	sessionCalls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/fnb/desktop/v1/policy":
			http.Error(w, "fail", http.StatusInternalServerError)
		case "/api/fnb/desktop/v1/staff/session":
			sessionCalls++
			_, _ = w.Write([]byte(`{"user":{"fullName":"Sam","role":"FB_WAITER","permissions":["api:tickets.open"]}}`))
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
	svc, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client(), NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()
	svc.mu.Lock()
	svc.baseURL = srv.URL
	dev, _ := svc.secrets.Load()
	dev.Token = "device"
	dev.StaffToken = "staff"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	svc.bootstrapAfterOpen(context.Background())
	if sessionCalls == 0 {
		t.Fatal("expected staff session validation independent of policy refresh")
	}
	if svc.StaffName() != "Sam" {
		t.Fatalf("staff %q", svc.StaffName())
	}
}

func TestBootstrapClearsRevokedStaffDespiteCachedIdentity(t *testing.T) {
	sessionCalls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/fnb/desktop/v1/policy":
			_, _ = w.Write([]byte(`{"apiVersion":"1","minClientVersion":"0.1.0","fiscalRoute":"NOT_CONFIGURED","profile":"CASHIER","printers":[]}`))
		case "/api/fnb/desktop/v1/staff/session":
			sessionCalls++
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"error":"Forbidden","code":"FORBIDDEN"}`))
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
	svc, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client(), NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()
	svc.mu.Lock()
	svc.baseURL = srv.URL
	svc.persistStaffIdentityLocked("Cached", "FB_WAITER", []string{"api:tickets.open"})
	dev, _ := svc.secrets.Load()
	dev.Token = "device"
	dev.StaffToken = "staff"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	svc.bootstrapAfterOpen(context.Background())
	if sessionCalls == 0 {
		t.Fatal("expected session check")
	}
	if svc.StaffName() != "" {
		t.Fatalf("expected revoked session cleared, got %q", svc.StaffName())
	}
	snap := svc.Snapshot()
	if snap.StaffAuthError != "session_expired" {
		t.Fatalf("auth error %q", snap.StaffAuthError)
	}
}