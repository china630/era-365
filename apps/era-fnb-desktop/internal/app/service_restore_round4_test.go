package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"era/fnb-desktop/internal/config"
)

func openRestoreFixture(t *testing.T, handler http.HandlerFunc) (*Service, *httptest.Server) {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	root := t.TempDir()
	settingsPath := filepath.Join(root, "settings.yaml")
	if err := config.Save(settingsPath, config.Default()); err != nil {
		t.Fatal(err)
	}
	svc, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client()})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.Close)
	return svc, srv
}

func TestSnapshotUpgradeWithoutBaseURLShowsConnect(t *testing.T) {
	svc, _ := openRestoreFixture(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.NotFound(w, r)
	}))
	svc.mu.Lock()
	dev, _ := svc.secrets.Load()
	dev.Token = "device"
	dev.StaffToken = "staff"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	svc.baseURL = ""
	svc.mu.Unlock()
	snap := svc.Snapshot()
	if snap.Phase != "connect" {
		t.Fatalf("phase %q", snap.Phase)
	}
	if snap.StaffRestorePending {
		t.Fatal("must not show restore spinner without a server URL")
	}
}

func TestRestoreTransientKeepsTokenAndAllowsCachedIdentity(t *testing.T) {
	sessionCalls := 0
	svc, srv := openRestoreFixture(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/fnb/desktop/v1/staff/session":
			sessionCalls++
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"error":"fail"}`))
		default:
			http.NotFound(w, r)
		}
	}))
	svc.mu.Lock()
	svc.baseURL = srv.URL
	svc.applyStaffSessionLocked("Cached Cook", "FB_KITCHEN", []string{"api:tickets.open"})
	dev, _ := svc.secrets.Load()
	dev.Token = "device"
	dev.StaffToken = "staff"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	if err := svc.restoreStaffSession(context.Background()); err != errStaffSessionTransient {
		t.Fatalf("got %v", err)
	}
	if svc.StaffName() != "Cached Cook" {
		t.Fatalf("name %q", svc.StaffName())
	}
	dev, _ = svc.secrets.Load()
	if dev.StaffToken != "staff" {
		t.Fatal("token cleared on transient")
	}
	if sessionCalls == 0 {
		t.Fatal("expected session call")
	}
}

func TestRestore429IsTransientNotLogout(t *testing.T) {
	svc, srv := openRestoreFixture(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/fnb/desktop/v1/staff/session" {
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"error":"Too Many Requests"}`))
			return
		}
		http.NotFound(w, r)
	}))
	svc.mu.Lock()
	svc.baseURL = srv.URL
	dev, _ := svc.secrets.Load()
	dev.Token = "device"
	dev.StaffToken = "staff"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	if err := svc.restoreStaffSession(context.Background()); err != errStaffSessionTransient {
		t.Fatalf("got %v", err)
	}
	if svc.Snapshot().StaffAuthError != "" {
		t.Fatal("429 must not end session")
	}
}

func TestRestoreInvalidTokenShowsStaffLogin(t *testing.T) {
	svc, srv := openRestoreFixture(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/fnb/desktop/v1/staff/session" {
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"error":"Staff session required","code":"STAFF_REQUIRED"}`))
			return
		}
		http.NotFound(w, r)
	}))
	svc.mu.Lock()
	svc.baseURL = srv.URL
	dev, _ := svc.secrets.Load()
	dev.Token = "device"
	dev.StaffToken = "bad"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	_ = svc.restoreStaffSession(context.Background())
	snap := svc.Snapshot()
	if snap.Phase != "staff" {
		t.Fatalf("phase %q", snap.Phase)
	}
	if snap.StaffAuthError != "session_expired" {
		t.Fatalf("auth %q", snap.StaffAuthError)
	}
	dev, _ = svc.secrets.Load()
	if dev.StaffToken != "" {
		t.Fatal("token must be cleared")
	}
}

func TestBackgroundRestoreEventuallyFillsIdentity(t *testing.T) {
	sessionCalls := 0
	svc, srv := openRestoreFixture(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/fnb/desktop/v1/policy":
			_, _ = w.Write([]byte(`{"apiVersion":"1","minClientVersion":"0.1.0","fiscalRoute":"NOT_CONFIGURED","profile":"CASHIER","printers":[]}`))
		case "/api/fnb/desktop/v1/staff/session":
			sessionCalls++
			if sessionCalls < 2 {
				w.WriteHeader(http.StatusServiceUnavailable)
				return
			}
			_, _ = w.Write([]byte(`{"user":{"fullName":"Ali","role":"FB_WAITER","permissions":["api:tickets.open"]}}`))
		default:
			http.NotFound(w, r)
		}
	}))
	svc.mu.Lock()
	svc.baseURL = srv.URL
	svc.orgCode = "org1"
	svc.persistConnectionLocked()
	dev, _ := svc.secrets.Load()
	dev.Token = "device"
	dev.StaffToken = "staff"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	for i := 0; i < 40; i++ {
		_ = svc.SyncStaffSession(context.Background())
		if svc.StaffName() == "Ali" {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("staff %q calls %d", svc.StaffName(), sessionCalls)
}