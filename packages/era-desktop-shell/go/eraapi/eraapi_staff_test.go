package eraapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestGetJSONWithStaffHeader(t *testing.T) {
	var gotStaff string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotStaff = r.Header.Get("X-Fnb-Staff")
		if gotStaff == "" {
			http.Error(w, `{"error":"STAFF_REQUIRED"}`, http.StatusUnauthorized)
			return
		}
		if gotStaff != "pin-session-token" {
			http.Error(w, `{"error":"Forbidden"}`, http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"user":{"fullName":"Ali"}}`))
	}))
	defer srv.Close()

	var dest struct {
		User struct {
			FullName string `json:"fullName"`
		} `json:"user"`
	}
	code, err := GetJSONWithStaff(context.Background(), srv.Client(), srv.URL, "device-token", "", &dest)
	if code != http.StatusUnauthorized || err == nil {
		t.Fatalf("expected 401 without staff header, code=%d err=%v", code, err)
	}
	gotStaff = ""
	code, err = GetJSONWithStaff(context.Background(), srv.Client(), srv.URL, "device-token", "wrong", &dest)
	if code != http.StatusForbidden || err == nil {
		t.Fatalf("expected 403 for wrong staff token, code=%d err=%v", code, err)
	}
	code, err = GetJSONWithStaff(context.Background(), srv.Client(), srv.URL, "device-token", "pin-session-token", &dest)
	if err != nil || code != http.StatusOK || dest.User.FullName != "Ali" {
		t.Fatalf("code=%d err=%v dest=%+v", code, err, dest)
	}
}