package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"era/fnb-desktop/internal/config"
)

func TestListStaffRequiresStaffHeader(t *testing.T) {
	var gotStaff string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/fnb/desktop/v1/staff" {
			http.NotFound(w, r)
			return
		}
		gotStaff = r.Header.Get("X-Fnb-Staff")
		if gotStaff == "" {
			http.Error(w, `{"error":"Staff session required","code":"STAFF_REQUIRED"}`, http.StatusUnauthorized)
			return
		}
		if gotStaff != "manager-pin-token" {
			http.Error(w, `{"error":"Forbidden","code":"FORBIDDEN"}`, http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"staff":[{"id":"w1","staffCode":"W1","fullName":"Ali","pinRole":"WAITER"}]}`))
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
	dev.Token = "device-token"
	dev.StaffToken = ""
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	_, err = svc.ListStaff(context.Background())
	if err == nil {
		t.Fatal("expected error without staff token")
	}

	svc.mu.Lock()
	dev, _ = svc.secrets.Load()
	dev.StaffToken = "wrong-token"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()
	_, err = svc.ListStaff(context.Background())
	if err == nil {
		t.Fatal("expected error with wrong staff token")
	}

	svc.mu.Lock()
	dev, _ = svc.secrets.Load()
	dev.StaffToken = "manager-pin-token"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()
	rows, err := svc.ListStaff(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if gotStaff != "manager-pin-token" || len(rows) != 1 {
		t.Fatalf("staff header %q rows=%+v", gotStaff, rows)
	}
}

func TestRestoreStaffSessionRequiresStaffHeader(t *testing.T) {
	var gotStaff string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/fnb/desktop/v1/staff/session" {
			http.NotFound(w, r)
			return
		}
		gotStaff = r.Header.Get("X-Fnb-Staff")
		if gotStaff != "waiter-pin-token" {
			http.Error(w, `{"error":"Staff session required","code":"STAFF_REQUIRED"}`, http.StatusUnauthorized)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"user":{"fullName":"Ali","role":"FB_WAITER","permissions":[]}}`))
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
	dev.Token = "device-token"
	dev.StaffToken = "waiter-pin-token"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	if err := svc.RestoreStaffSession(context.Background()); err != nil {
		t.Fatal(err)
	}
	if gotStaff != "waiter-pin-token" {
		t.Fatalf("header %q", gotStaff)
	}
	if svc.StaffName() != "Ali" {
		t.Fatalf("name %q", svc.StaffName())
	}
}

func TestRestoreStaffSessionEndsOnForbiddenBody(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/fnb/desktop/v1/staff/session" {
			http.NotFound(w, r)
			return
		}
		http.Error(w, `{"error":"Forbidden","code":"FORBIDDEN"}`, http.StatusForbidden)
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
	dev.Token = "device-token"
	dev.StaffToken = "pin-token"
	dev.Status = "ACTIVE"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	err = svc.RestoreStaffSession(context.Background())
	if err == nil {
		t.Fatal("expected session end error")
	}
	snap := svc.Snapshot()
	if snap.Phase != "staff" || snap.StaffAuthError != "session_expired" {
		t.Fatalf("%+v", snap)
	}
}