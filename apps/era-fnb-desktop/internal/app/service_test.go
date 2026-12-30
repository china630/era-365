package app

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"era/fnb-desktop/internal/config"
)

func TestFlowAndQuit(t *testing.T) {
	approved := false
	var gotProduct string
	var loginOrgNo string
	var loginStandalone string
	var ops = map[string]int{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.URL.Path == "/v1/connector/resolve":
			gotProduct = r.URL.Query().Get("product")
			if r.URL.Query().Get("orgCode") == "403" {
				w.WriteHeader(http.StatusForbidden)
				return
			}
			_, _ = w.Write([]byte(`{"baseUrl":"` + "http://" + r.Host + `"}`))
		case r.URL.Path == "/api/auth/login":
			loginStandalone = r.Header.Get("X-Era-Standalone-Auth")
			var body struct {
				OrgNo string `json:"orgNo"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			loginOrgNo = body.OrgNo
			_, _ = w.Write([]byte(`{
				"authenticated":true,
				"token":"staff-token",
				"user":{"login":"cashier","fullName":"Cashier","permissions":["api:tickets.open"]},
				"data":{"user":{"login":"cashier","fullName":"Cashier","permissions":["api:tickets.open"]}}
			}`))
		case r.URL.Path == "/api/fnb/desktop/v1/register" && r.Method == http.MethodPost:
			_, _ = w.Write([]byte(`{"deviceId":"dev-1","status":"PENDING","claimSecret":"claim-1"}`))
		case r.URL.Path == "/api/fnb/desktop/v1/register/dev-1":
			if !approved {
				_, _ = w.Write([]byte(`{"status":"PENDING"}`))
				return
			}
			_, _ = w.Write([]byte(`{"status":"ACTIVE","token":"device-token","profile":"CASHIER"}`))
		case r.URL.Path == "/api/fnb/desktop/v1/policy":
			_, _ = w.Write([]byte(`{"apiVersion":"1","minClientVersion":"0.1.0","fiscalRoute":"NOT_CONFIGURED","profile":"CASHIER","printers":[],"switches":{"payments.bankRefFieldsEnabled":"false"}}`))
		case r.URL.Path == "/api/fnb/desktop/v1/catalog":
			_, _ = w.Write([]byte(`{"categories":[],"halls":[]}`))
		case r.URL.Path == "/api/fnb/desktop/v1/ops":
			var body struct {
				ClientOpID string `json:"clientOpId"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			ops[body.ClientOpID]++
			_, _ = w.Write([]byte(`{"ok":true}`))
		case r.URL.Path == "/api/fnb/desktop/v1/heartbeat":
			_, _ = w.Write([]byte(`{"ok":true}`))
		case r.URL.Path == "/api/fnb/desktop/v1/pin":
			_, _ = w.Write([]byte(`{"token":"pin-staff-token","user":{"fullName":"Cashier","role":"FB_CASHIER","permissions":["api:tickets.open"]}}`))
		case r.URL.Path == "/api/fnb/desktop/v1/staff/session":
			_, _ = w.Write([]byte(`{"user":{"fullName":"Cashier","role":"FB_CASHIER","permissions":["api:tickets.open"]}}`))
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
	svc, err := Open(Options{Root: root, Settings: settingsPath, HTTP: srv.Client(), NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()

	if svc.WindowCloseAction() != "confirm_quit" {
		t.Fatalf("login close %s", svc.WindowCloseAction())
	}
	if err := svc.SetManualServerURL("https://pos.example.test"); err == nil {
		t.Fatal("manual url must require technician mode")
	}
	if err := svc.ConnectOrg(context.Background(), "403"); err == nil || err.Error() != "org_suspended" {
		t.Fatalf("suspended %v", err)
	}
	if snap := svc.Snapshot(); snap.ErrorCode != "org_suspended" {
		t.Fatalf("snapshot error %q", snap.ErrorCode)
	}
	if err := svc.ConnectOrg(context.Background(), "100"); err != nil {
		t.Fatal(err)
	}
	if gotProduct != "fnb" {
		t.Fatalf("product %s", gotProduct)
	}
	if err := svc.Login(context.Background(), "cashier", "secret"); err != nil {
		t.Fatal(err)
	}
	if loginOrgNo != "100" {
		t.Fatalf("login orgNo %q", loginOrgNo)
	}
	if loginStandalone != "1" {
		t.Fatalf("standalone header %q", loginStandalone)
	}
	if err := svc.Register(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := svc.PollApproval(context.Background()); err != nil {
		t.Fatal(err)
	}
	if svc.Snapshot().Phase != "pending" {
		t.Fatalf("phase %s", svc.Snapshot().Phase)
	}
	if err := svc.Refresh(context.Background()); err == nil {
		t.Fatal("pending device must not sync")
	}
	approved = true
	if err := svc.PollApproval(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := svc.Refresh(context.Background()); err != nil {
		t.Fatal(err)
	}
	if svc.Snapshot().Phase != "staff" {
		t.Fatalf("expected staff phase before PIN login, got %s", svc.Snapshot().Phase)
	}
	if err := svc.StaffPinLogin(context.Background(), "cashier", "1234"); err != nil {
		t.Fatal(err)
	}
	if err := svc.Refresh(context.Background()); err != nil {
		t.Fatal(err)
	}
	snap := svc.Snapshot()
	if snap.Phase != "ready" || snap.Offline || snap.Fiscal != "NOT_CONFIGURED" || snap.PrintersTotal != 0 {
		t.Fatalf("%+v", snap)
	}
	if snap.PolicyAt == "" {
		t.Fatal("policy time missing")
	}
	if value, _, ok, err := svc.cache.Get("catalog"); err != nil || !ok || value == "" {
		t.Fatalf("catalog cache %q ok=%v err=%v", value, ok, err)
	}
	if svc.WindowCloseAction() != "hide_tray" {
		t.Fatalf("working close %s", svc.WindowCloseAction())
	}
	svc.EndShift()
	if svc.IsQuitting() {
		t.Fatal("end shift must not quit")
	}
	if svc.WindowCloseAction() != "confirm_quit" {
		t.Fatalf("after end shift %s", svc.WindowCloseAction())
	}
	svc.BeginQuit()
	if svc.WindowCloseAction() != "allow_exit" {
		t.Fatalf("restart/quit %s", svc.WindowCloseAction())
	}
	id, err := svc.EnqueuePing(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if ops[id] != 1 {
		t.Fatalf("ping deliveries %d", ops[id])
	}
	if err := svc.PrintTestPage(context.Background(), "Mock", 80, "CP857"); err != nil {
		t.Fatal(err)
	}
}

func TestCachedCatalogOffline(t *testing.T) {
	root := t.TempDir()
	settingsPath := filepath.Join(root, "settings.yaml")
	if err := config.Save(settingsPath, config.Default()); err != nil {
		t.Fatal(err)
	}
	svc, err := Open(Options{Root: root, Settings: settingsPath, HTTP: &http.Client{}, NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.Close()
	if err := svc.cache.Put("catalog", `{"categories":[{"id":"c1"}]}`, svc.now()); err != nil {
		t.Fatal(err)
	}
	svc.offline = true
	raw, _, ok, err := svc.cache.Get("catalog")
	if err != nil || !ok || raw == "" {
		t.Fatalf("cache %s %v %v", raw, ok, err)
	}
	if !svc.Snapshot().Offline {
		t.Fatal("expected offline flag")
	}
}
