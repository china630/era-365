package eraapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestResolve(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("product") == "fnb" && r.URL.Query().Get("orgCode") == "100" {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"baseUrl":"https://fnb.example.test"}`))
			return
		}
		if r.URL.Query().Get("orgCode") == "403" {
			http.Error(w, "suspended", http.StatusForbidden)
			return
		}
		if r.URL.Query().Get("orgCode") == "429" {
			w.Header().Set("Retry-After", "15")
			http.Error(w, "slow", http.StatusTooManyRequests)
			return
		}
		http.NotFound(w, r)
	}))
	defer srv.Close()

	ok, err := Resolve(context.Background(), srv.Client(), srv.URL, "100", "fnb")
	if err != nil || ok.Kind != ResolveOK || ok.BaseURL != "https://fnb.example.test" {
		t.Fatalf("%+v %v", ok, err)
	}
	sus, err := Resolve(context.Background(), srv.Client(), srv.URL, "403", "fnb")
	if err != nil || sus.Kind != ResolveSuspended {
		t.Fatalf("%+v %v", sus, err)
	}
	rate, err := Resolve(context.Background(), srv.Client(), srv.URL, "429", "fnb")
	if err != nil || rate.Kind != ResolveRateLimited || rate.RetryAfter != "15" {
		t.Fatalf("%+v %v", rate, err)
	}
	_, err = Resolve(context.Background(), srv.Client(), "http://127.0.0.1:1", "100", "fnb")
	if err == nil {
		t.Fatal("expected network error")
	}
}
