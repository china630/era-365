package capture_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"era/lab-connector/internal/core/capture"
)

func TestEnsurePilotListenersAddsMythic(t *testing.T) {
	cfg := capture.Config{Listeners: []capture.ListenerConfig{
		{Name: "mindray-hl7", Device: "mindray", Transport: "tcp-server", Addr: "0.0.0.0:7118"},
	}}
	out := capture.EnsurePilotListeners(cfg)
	found := false
	for _, l := range out.Listeners {
		if l.Name == "mythic-18-tcp" && l.Ack == "mythic" && l.Framer == "mythic-c2" {
			found = true
		}
	}
	if !found {
		t.Fatalf("%+v", out.Listeners)
	}
}

func TestOldYAMLEmptyAckGetsDeviceDefaults(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "capture.yaml")
	body := `listeners:
  - name: finecare-tcp
    device: finecare
    transport: tcp-server
    addr: "0.0.0.0:8001"
    allow: ["127.0.0.1"]
    framer: autodetect
    ack: ""
  - name: mythic-18-tcp
    device: mythic
    transport: tcp-server
    addr: "0.0.0.0:8002"
    allow: ["127.0.0.1"]
    framer: autodetect
    ack: ""
`
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	cfg, err := capture.LoadConfig(path)
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range cfg.Listeners {
		switch l.Name {
		case "finecare-tcp":
			if l.Ack != "hl7" || l.AckFraming != "mirror" || l.Encoding != "utf-8" {
				t.Fatalf("finecare defaults: %+v", l)
			}
		case "mythic-18-tcp":
			if l.Ack != "mythic" || l.Framer != "mythic-c2" || l.Encoding != "utf-8" {
				t.Fatalf("mythic defaults: %+v", l)
			}
		}
	}
}

func TestFinecareAckFramingOverride(t *testing.T) {
	base := capture.ListenerConfig{Device: "finecare", Transport: "tcp-server", Ack: "hl7"}
	legacy := capture.ApplyDeviceDefaults(base)
	legacy.AckFraming = "none"
	legacy = capture.ApplyDeviceDefaults(legacy)
	if legacy.AckFraming != "mirror" {
		t.Fatalf("legacy none: %+v", legacy.AckFraming)
	}
	bare := base
	bare.AckFraming = "bare"
	bare = capture.ApplyDeviceDefaults(bare)
	if bare.AckFraming != "bare" {
		t.Fatalf("bare override: %s", bare.AckFraming)
	}
	forced := base
	forced.AckFraming = "mllp"
	forced = capture.ApplyDeviceDefaults(forced)
	if forced.AckFraming != "mllp" {
		t.Fatalf("mllp override: %s", forced.AckFraming)
	}
	if capture.ResolveAckFraming("mirror", true) != "mllp" || capture.ResolveAckFraming("mirror", false) != "none" {
		t.Fatal("mirror")
	}
	if capture.ResolveAckFraming("bare", true) != "none" || capture.ResolveAckFraming("mllp", false) != "mllp" {
		t.Fatal("explicit")
	}
}

func TestConfigJSONRoundTripCamelCase(t *testing.T) {
	cfg := capture.Config{Listeners: []capture.ListenerConfig{{
		Name: "mythic-18-tcp", Device: "mythic", Transport: "tcp-server", Addr: "0.0.0.0:8002",
		Allow: []string{"10.10.50.203"}, LocalSendMode: "manual",
	}}}
	b, err := json.Marshal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	s := string(b)
	for _, key := range []string{`"listeners"`, `"name"`, `"addr"`, `"localSendMode"`} {
		if !strings.Contains(s, key) {
			t.Fatalf("missing %s in %s", key, s)
		}
	}
	var back capture.Config
	if err := json.Unmarshal(b, &back); err != nil {
		t.Fatal(err)
	}
	if back.Listeners[0].Addr != cfg.Listeners[0].Addr {
		t.Fatalf("%+v", back)
	}
}

func TestDefaultConfigIncludesAll(t *testing.T) {
	cfg := capture.DefaultConfig()
	var mindray, fine, mythic bool
	for _, l := range cfg.Listeners {
		switch l.Name {
		case "mindray-hl7":
			mindray = l.Ack == "hl7" && l.AckFraming == "mllp" && l.Encoding == "latin1"
		case "finecare-tcp":
			fine = true
		case "finecare-udp-8001", "finecare-udp-20035":
			fine = true
			if l.Enabled == nil || *l.Enabled {
				t.Fatalf("udp listener %s should default disabled: %+v", l.Name, l)
			}
		case "mythic-18-tcp":
			mythic = l.Addr == "0.0.0.0:8002"
		}
	}
	if !mindray || !fine || !mythic {
		t.Fatalf("mindray=%v fine=%v mythic=%v", mindray, fine, mythic)
	}
}
