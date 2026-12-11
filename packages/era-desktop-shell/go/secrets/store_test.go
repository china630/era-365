package secrets

import "testing"

func TestRoundTrip(t *testing.T) {
	s := NewStore(t.TempDir())
	in := Device{DeviceID: "dev-1", Token: "tok", ClaimSecret: "claim", StaffToken: "staff", Status: "PENDING"}
	if err := s.Save(in); err != nil {
		t.Fatal(err)
	}
	out, err := s.Load()
	if err != nil {
		t.Fatal(err)
	}
	if out.Token != "tok" || out.DeviceID != "dev-1" || out.ClaimSecret != "claim" || out.StaffToken != "staff" {
		t.Fatalf("%+v", out)
	}
	if err := s.Clear(); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Load(); err == nil {
		t.Fatal("expected missing file")
	}
}
