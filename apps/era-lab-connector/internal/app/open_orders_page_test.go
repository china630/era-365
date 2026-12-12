package app

import (
	"encoding/json"
	"testing"
)

func TestOpenOrdersPageJSON(t *testing.T) {
	raw := []byte(`{"patient":{"refCode":"P-000010"},"orders":[{"orderId":"ord-1","status":"ORDERED","testCode":"CBC","serviceCodes":["LAB-CBC"],"createdAt":"2026-12-10T08:00:00Z"}]}`)
	page := openOrdersPageJSON(raw, "10")
	var body struct {
		Data []struct {
			ID       string `json:"id"`
			Status   string `json:"status"`
			TestCode string `json:"testCode"`
			Patient  struct {
				RefCode string `json:"refCode"`
			} `json:"patientRef"`
		} `json:"data"`
		Total int `json:"total"`
	}
	if err := json.Unmarshal(page, &body); err != nil {
		t.Fatal(err)
	}
	if body.Total != 1 || body.Data[0].ID != "ord-1" || body.Data[0].TestCode != "CBC" {
		t.Fatalf("%+v", body)
	}
	if body.Data[0].Patient.RefCode != "P-000010" {
		t.Fatalf("ref %s", body.Data[0].Patient.RefCode)
	}
}

func TestOpenOrdersPageJSONEmpty(t *testing.T) {
	page := openOrdersPageJSON([]byte(`{"patient":null,"orders":[]}`), "P-1")
	var body struct {
		Total int   `json:"total"`
		Data  []any `json:"data"`
	}
	if err := json.Unmarshal(page, &body); err != nil {
		t.Fatal(err)
	}
	if body.Total != 0 || len(body.Data) != 0 {
		t.Fatalf("%+v", body)
	}
}
