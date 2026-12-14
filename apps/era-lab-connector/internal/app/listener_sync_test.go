package app

import (
	"testing"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/eraapi"
)

func TestListenerSyncPayloadKeepsLiveAddrAndOmitsSendMode(t *testing.T) {
	off := false
	rows := listenerSyncPayload([]capture.ListenerConfig{
		{Name: "mythic-18-tcp", Device: "mythic", Driver: "mythic-c2", Transport: "tcp-server", Addr: "0.0.0.0:8002", Ack: "mythic", ServerSendMode: "AUTO_SEND"},
		{Name: "finecare-udp-8001", Device: "finecare", Enabled: &off},
	})
	if len(rows) != 1 {
		t.Fatalf("rows %d", len(rows))
	}
	if rows[0].DeviceTypeID != "orphee.mythic18" {
		t.Fatalf("type %s", rows[0].DeviceTypeID)
	}
	if rows[0].Addr != "0.0.0.0:8002" || rows[0].Ack != "mythic" {
		t.Fatalf("runtime changed: %+v", rows[0])
	}
}

func TestBindSyncedDeviceIDsDoesNotTouchAddr(t *testing.T) {
	in := []capture.ListenerConfig{
		{Name: "mythic-18-tcp", Addr: "0.0.0.0:8002", Ack: "mythic"},
		{Name: "mindray-hl7", EraDeviceID: "keep", Addr: "0.0.0.0:7118"},
	}
	out, changed := bindSyncedDeviceIDs(in, []eraapi.ListenerSyncDevice{
		{ID: "dev-m", Name: "mythic-18-tcp", DeviceTypeID: "orphee.mythic18"},
		{ID: "dev-other", Name: "mindray-hl7"},
	})
	if !changed {
		t.Fatal("expected a new bind")
	}
	if out[0].EraDeviceID != "dev-m" || out[0].Addr != "0.0.0.0:8002" || out[0].Ack != "mythic" {
		t.Fatalf("mythic %+v", out[0])
	}
	if out[1].EraDeviceID != "keep" || out[1].Addr != "0.0.0.0:7118" {
		t.Fatalf("existing bind %+v", out[1])
	}
}
