package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"era/fnb-desktop/internal/config"
)

func TestPostStaffForbiddenTriggersSessionRevalidate(t *testing.T) {
	var sessionCalls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/fnb/desktop/v1/ops":
			http.Error(w, `{"error":"Forbidden","code":"FORBIDDEN"}`, http.StatusForbidden)
		case "/api/fnb/desktop/v1/staff/session":
			sessionCalls.Add(1)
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
	svc, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client()})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()

	svc.mu.Lock()
	svc.baseURL = srv.URL
	dev, _ := svc.secrets.Load()
	dev.Token = "device"
	dev.StaffToken = "staff"
	_ = svc.secrets.Save(dev)
	svc.mu.Unlock()

	_, err = svc.postStaff(context.Background(), srv.URL+"/api/fnb/desktop/v1/ops", "device", "staff", map[string]any{"kind": "noop"}, nil)
	if err == nil {
		t.Fatal("expected ops forbidden")
	}

	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		if sessionCalls.Load() > 0 {
			return
		}
		time.Sleep(30 * time.Millisecond)
	}
	t.Fatal("expected GET staff/session after staff POST 403")
}