package version

import "testing"

func TestCheck(t *testing.T) {
	ok := Sources{Go: "0.1.0", ConfigYML: "0.1.0", ProductVersion: "0.1.0", FileVersion: "0.1.0", Tray: "0.1.0"}
	if err := Check(ok); err != nil {
		t.Fatal(err)
	}
	bad := ok
	bad.Tray = "0.5.0"
	if err := Check(bad); err == nil {
		t.Fatal("expected mismatch")
	}
}
