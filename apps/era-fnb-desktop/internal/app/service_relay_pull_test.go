package app

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"era/desktop-shell/print"
)

func relayPullService(t *testing.T, handler http.HandlerFunc) *Service {
	t.Helper()
	svc := shiftService(t, handler)
	svc.offline = false
	kitchenPolicy(svc, "127.0.0.1", 1)
	svc.policy.Printers = []PrinterView{
		{ID: "kit1", Name: "Kitchen", Kind: "NETWORK", WidthMm: 80, CodePage: "CP857", Host: "127.0.0.1", Port: 1, Status: "ready"},
	}
	return svc
}

func TestPullRelayJobsQueuesDistinctAcks(t *testing.T) {
	payloadB64 := base64.StdEncoding.EncodeToString([]byte{0x1b, 'T'})
	call := 0
	addrGood, _, stop, err := print.ListenTCP()
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	host, port := splitAddr(t, addrGood)

	svc := relayPullService(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/fnb/desktop/v1/print-relay" {
			http.NotFound(w, r)
			return
		}
		call++
		seq := call
		_ = json.NewEncoder(w).Encode(map[string]any{
			"jobs": []map[string]any{{
				"clientPrintJobId": "pj-same",
				"deliverySeq":      seq,
				"type":             "KITCHEN_TICKET",
				"payload": map[string]any{
					"printerId":  "kit1",
					"payloadB64": payloadB64,
				},
			}},
		})
	})

	ctx := context.Background()
	svc.pullRelayJobs(ctx)

	svc.mu.Lock()
	svc.policy.Printers[0].Host = host
	svc.policy.Printers[0].Port = port
	svc.mu.Unlock()
	svc.pullRelayJobs(ctx)

	pending, err := svc.out.Pending(time.Now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	var acks []string
	for _, item := range pending {
		if item.Kind == "print.relayAck" {
			acks = append(acks, item.ClientOpID)
		}
	}
	if len(acks) < 2 {
		t.Fatalf("expected 2 ack ops, got %#v", acks)
	}
	want := map[string]bool{"pj-same-ack-1": false, "pj-same-ack-2": false}
	for _, id := range acks {
		if _, ok := want[id]; ok {
			want[id] = true
		}
	}
	for id, seen := range want {
		if !seen {
			t.Fatalf("missing ack %s in %#v", id, acks)
		}
	}
}