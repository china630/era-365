package app

import (
	"errors"
	"net/http"
	"testing"
)

func TestMapStaffSessionHTTPForbiddenUsesCode(t *testing.T) {
	body := []byte(`{"error":"Forbidden","code":"FORBIDDEN"}`)
	err := mapStaffSessionHTTP(http.StatusForbidden, body)
	var pinErr *staffPinError
	if !errors.As(err, &pinErr) || pinErr.code != "session_expired" {
		t.Fatalf("got %v", err)
	}
}

func TestMapStaffPinHTTPForbiddenIsActionNotInvalidPin(t *testing.T) {
	body := []byte(`{"error":"Forbidden","code":"FORBIDDEN"}`)
	err := mapStaffPinHTTP(http.StatusForbidden, body)
	var pinErr *staffPinError
	if !errors.As(err, &pinErr) || pinErr.code != "forbidden" {
		t.Fatalf("got %v", err)
	}
}

func TestMapStaffSessionHTTPPrefersCodeOverErrorText(t *testing.T) {
	body := []byte(`{"error":"Invalid login or PIN","code":"FORBIDDEN"}`)
	err := mapStaffSessionHTTP(http.StatusForbidden, body)
	var pinErr *staffPinError
	if !errors.As(err, &pinErr) || pinErr.code != "session_expired" {
		t.Fatalf("got %v", err)
	}
}