package eraapi

import (
	"encoding/json"
	"testing"
)

func TestRawResultsResponseClosedOrder(t *testing.T) {
	cases := []struct {
		name   string
		body   string
		closed bool
		status string
	}{
		{"old server without results", `{"accepted":1,"duplicates":0,"ids":["a"]}`, false, ""},
		{"all closed", `{"accepted":2,"duplicates":0,"ids":["a","b"],"results":[` +
			`{"id":"a","distState":"STORED","status":"CLOSED","orderClosed":true,"orderStatus":"PUBLISHED"},` +
			`{"id":"b","distState":"STORED","status":"CLOSED","orderClosed":true,"orderStatus":"PUBLISHED"}]}`, true, "PUBLISHED"},
		{"mixed batch is not dropped", `{"accepted":2,"duplicates":0,"ids":["a","b"],"results":[` +
			`{"id":"a","distState":"STORED","status":"CLOSED","orderClosed":true,"orderStatus":"COMPLETED"},` +
			`{"id":"b","distState":"DISTRIBUTED","status":"DISTRIBUTED","orderClosed":false,"orderStatus":null}]}`, false, ""},
		{"stored without order", `{"accepted":1,"duplicates":0,"ids":["a"],"results":[` +
			`{"id":"a","distState":"STORED","status":"STORED","orderClosed":false,"orderStatus":null}]}`, false, ""},
		{"cancelled", `{"accepted":0,"duplicates":1,"ids":["a"],"results":[` +
			`{"id":"a","distState":"STORED","status":"CLOSED","orderClosed":true,"orderStatus":"CANCELLED"}]}`, true, "CANCELLED"},
	}
	for _, tc := range cases {
		var r RawResultsResponse
		if err := json.Unmarshal([]byte(tc.body), &r); err != nil {
			t.Fatalf("%s: %v", tc.name, err)
		}
		closed, status := r.ClosedOrder()
		if closed != tc.closed || status != tc.status {
			t.Fatalf("%s: got (%v,%q) want (%v,%q)", tc.name, closed, status, tc.closed, tc.status)
		}
	}
	var nilResp *RawResultsResponse
	if closed, _ := nilResp.ClosedOrder(); closed {
		t.Fatal("nil response must not be closed")
	}
}
