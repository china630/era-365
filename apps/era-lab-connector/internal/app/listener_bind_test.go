package app

import (
	"testing"

	"era/lab-connector/internal/core/capture"
)

func TestAutoBindListeners(t *testing.T) {
	listeners := []capture.ListenerConfig{
		{Name: "Hematology", Device: "mindray"},
		{Name: "spare", Device: "other", Transport: "tcp-server"},
		{Name: "already", Device: "mindray", EraDeviceID: "keep"},
	}
	devices := []eraBindDevice{
		{ID: "dev-1", Name: "Hematology", Vendor: "Mindray", Model: "BS", Protocol: "HL7"},
		{ID: "dev-2", Name: "Chemistry", Vendor: "Mindray", Model: "AU", Protocol: "HL7"},
	}
	out, changed := autoBindListeners(listeners, devices)
	if !changed {
		t.Fatal("expected a bind")
	}
	if out[0].EraDeviceID != "dev-1" {
		t.Fatalf("name match got %q", out[0].EraDeviceID)
	}
	if out[1].EraDeviceID != "" {
		t.Fatalf("ambiguous protocol must stay unbound, got %q", out[1].EraDeviceID)
	}
	if out[2].EraDeviceID != "keep" {
		t.Fatalf("existing bind changed to %q", out[2].EraDeviceID)
	}
}

func TestAutoBindDoesNotBindAnotherDeviceOfTheSameType(t *testing.T) {
	listeners := []capture.ListenerConfig{{
		Name: "mythic-18-tcp", Device: "mythic", Driver: "mythic-c2",
		Addr: "0.0.0.0:8002", Ack: "mythic",
	}}
	devices := []eraBindDevice{{
		ID: "dev-other", Name: "mythic-spare", DeviceTypeID: "orphee.mythic18",
		Vendor: "Orphee", Model: "Mythic 18", Protocol: "mythic-c2",
	}}
	out, changed := autoBindListeners(listeners, devices)
	if changed || out[0].EraDeviceID != "" {
		t.Fatalf("same type must stay unbound: %+v changed=%v", out[0], changed)
	}
	if out[0].Addr != "0.0.0.0:8002" || out[0].Ack != "mythic" {
		t.Fatalf("port or ACK changed: %+v", out[0])
	}
}

func TestApplyServerListenerFieldsKeepsPortAndAck(t *testing.T) {
	l := capture.ListenerConfig{Addr: "0.0.0.0:8002", Ack: "mythic", Transport: "tcp-server"}
	changed := applyServerListenerFields(&l, "tcp-client", []string{"10.0.0.1"}, "latin1", "hl7")
	if !changed {
		t.Fatal("expected non-port fields to apply")
	}
	if l.Addr != "0.0.0.0:8002" || l.Ack != "mythic" {
		t.Fatalf("port or ACK overwritten: %+v", l)
	}
	if l.Transport != "tcp-client" || l.Encoding != "latin1" || l.Framer != "hl7" {
		t.Fatalf("other fields: %+v", l)
	}
}
