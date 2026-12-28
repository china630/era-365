package app

import "testing"

func TestParseStaffLoginResponse(t *testing.T) {
	t.Run("nest flat", func(t *testing.T) {
		token, user, ok := parseStaffLoginResponse([]byte(`{
			"token":"jwt-1",
			"user":{"login":"cashier","fullName":"Cashier One","permissions":["api:tickets.open"]}
		}`))
		if !ok || token != "jwt-1" || user.Login != "cashier" || user.FullName != "Cashier One" || len(user.Permissions) != 1 {
			t.Fatalf("%q %+v %v", token, user, ok)
		}
	})
	t.Run("bff envelope", func(t *testing.T) {
		token, user, ok := parseStaffLoginResponse([]byte(`{
			"authenticated":true,
			"token":"jwt-2",
			"user":{"login":"mgr","fullName":"Manager","permissions":["api:tickets.void"]},
			"data":{"user":{"login":"mgr","fullName":"Manager","permissions":["api:tickets.void"]}}
		}`))
		if !ok || token != "jwt-2" || user.FullName != "Manager" {
			t.Fatalf("%q %+v %v", token, user, ok)
		}
	})
	t.Run("token in data", func(t *testing.T) {
		_, _, ok := parseStaffLoginResponse([]byte(`{
			"authenticated":true,
			"data":{"token":"jwt-3","user":{"login":"w1","fullName":"W"}}
		}`))
		if !ok {
			t.Fatal("expected token from data")
		}
	})
	t.Run("authenticated without token", func(t *testing.T) {
		_, _, ok := parseStaffLoginResponse([]byte(`{"authenticated":true,"user":{"login":"x"}}`))
		if ok {
			t.Fatal("expected failure")
		}
	})
}