package eraapi_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"era/lab-connector/internal/core/eraapi"
)

// Clinic LIS shape on dev 9459c994 (nightly server): config carries the analyte
// dictionary and device code maps; raw-results accepts the connector body and
// can answer orderClosed for an already closed order.
func TestClinicDev9459ConfigDictionaryAndRawResults(t *testing.T) {
	var sawConfig, sawResults bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if got := r.Header.Get("User-Agent"); got != "ERA-Lab-Connector/0.5.0" {
			t.Errorf("user-agent %q", got)
		}
		if r.Header.Get("Authorization") == "" || r.Header.Get("X-Era-Signature") == "" {
			t.Errorf("missing auth headers on %s", r.URL.Path)
		}
		switch r.URL.Path {
		case "/api/lis/v1/config":
			if r.Method != http.MethodGet {
				t.Fatalf("config method %s", r.Method)
			}
			sawConfig = true
			w.Header().Set("ETag", "etag-9459")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"configVersion": "cv1",
				"capabilities":  []string{"match.labOrderId", "raw-results", "board.panelStatus", "send-panels"},
				"analytes": []map[string]any{{
					"code":  "GLU",
					"unit":  "mmol/L",
					"label": map[string]string{"az": "Qlükoza", "ru": "Глюкоза", "en": "Glucose"},
				}},
				"devices": []map[string]any{{
					"id":   "dev-bs",
					"name": "Mindray BS-240Pro",
					"codeMap": []map[string]any{{
						"deviceCode":  "GLU",
						"analyteCode": "GLU",
						"unitFactor":  1,
					}},
				}},
			})
		case "/api/lis/v1/raw-results":
			if r.Method != http.MethodPost {
				t.Fatalf("results method %s", r.Method)
			}
			sawResults = true
			body, _ := io.ReadAll(r.Body)
			var payload map[string]any
			if err := json.Unmarshal(body, &payload); err != nil {
				t.Fatal(err)
			}
			if payload["source"] != "INSTRUMENT" || payload["receivedAt"] == nil {
				t.Fatalf("payload %#v", payload)
			}
			lines, _ := payload["lines"].([]any)
			if len(lines) != 1 {
				t.Fatalf("lines %#v", payload["lines"])
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"accepted":   1,
				"duplicates": 0,
				"ids":        []string{"raw-1"},
				"results": []map[string]any{{
					"id":          "raw-1",
					"distState":   "STORED",
					"status":      "CLOSED",
					"orderClosed": true,
					"orderStatus": "PUBLISHED",
				}},
			})
		default:
			t.Fatalf("unexpected path %s", r.URL.Path)
		}
	}))
	defer srv.Close()

	client := eraapi.NewMachineClient(srv.URL, "token-test")
	cfg, etag, err := client.Config(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	if etag != "etag-9459" || cfg == nil {
		t.Fatalf("etag %q cfg %#v", etag, cfg)
	}
	var decoded struct {
		Capabilities []string `json:"capabilities"`
		Analytes     []struct {
			Code string `json:"code"`
		} `json:"analytes"`
		Devices []struct {
			Name    string `json:"name"`
			CodeMap []struct {
				DeviceCode  string `json:"deviceCode"`
				AnalyteCode string `json:"analyteCode"`
			} `json:"codeMap"`
		} `json:"devices"`
	}
	if err := json.Unmarshal(cfg.Raw, &decoded); err != nil {
		t.Fatal(err)
	}
	if len(decoded.Analytes) != 1 || decoded.Analytes[0].Code != "GLU" {
		t.Fatalf("dictionary %#v", decoded.Analytes)
	}
	if len(decoded.Devices) != 1 || decoded.Devices[0].Name != "Mindray BS-240Pro" ||
		decoded.Devices[0].CodeMap[0].AnalyteCode != "GLU" {
		t.Fatalf("devices %#v", decoded.Devices)
	}
	foundRaw := false
	for _, cap := range decoded.Capabilities {
		if cap == "raw-results" {
			foundRaw = true
		}
	}
	if !foundRaw {
		t.Fatalf("capabilities %#v", decoded.Capabilities)
	}

	raw, err := client.PostRawResults(context.Background(), map[string]any{
		"schema":         "raw-results",
		"source":         "INSTRUMENT",
		"idempotencyKey": "idem-9459-0001",
		"receivedAt":     "2026-12-10T08:00:00Z",
		"vendor":         "Mindray",
		"model":          "BS-240Pro",
		"lines": []map[string]any{{
			"deviceCode": "GLU",
			"valueRaw":   "5.1",
			"observedAt": "2026-12-10T07:55:00Z",
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	var resp eraapi.RawResultsResponse
	if err := json.Unmarshal(raw, &resp); err != nil {
		t.Fatal(err)
	}
	closed, status := resp.ClosedOrder()
	if !closed || status != "PUBLISHED" || resp.Accepted != 1 {
		t.Fatalf("closed=%v status=%s resp=%+v", closed, status, resp)
	}
	if !sawConfig || !sawResults {
		t.Fatalf("saw config=%v results=%v", sawConfig, sawResults)
	}
}
