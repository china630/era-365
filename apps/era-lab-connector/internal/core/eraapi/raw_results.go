package eraapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/url"
)

// RawResultOutcome is the per-result answer of the server (additive field; older servers omit it).
type RawResultOutcome struct {
	ID          string `json:"id"`
	DistState   string `json:"distState"`
	Status      string `json:"status"`
	OrderClosed bool   `json:"orderClosed"`
	OrderStatus string `json:"orderStatus"`
}

type RawResultsResponse struct {
	Accepted   int                `json:"accepted"`
	Duplicates int                `json:"duplicates"`
	IDs        []string           `json:"ids"`
	Results    []RawResultOutcome `json:"results"`
}

// ClosedOrder reports whether the server says the order is closed for every result of the batch
// and returns the order status (PUBLISHED, COMPLETED or CANCELLED). Mixed or missing outcomes
// (old server, partially closed batch) return false so the row is never dropped by mistake.
func (r *RawResultsResponse) ClosedOrder() (bool, string) {
	if r == nil || len(r.Results) == 0 {
		return false, ""
	}
	status := ""
	for _, res := range r.Results {
		if !res.OrderClosed && res.Status != "CLOSED" {
			return false, ""
		}
		if status == "" {
			status = res.OrderStatus
		}
	}
	return true, status
}

func (c *StaffClient) PostRawResults(ctx context.Context, body map[string]any) (*RawResultsResponse, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/api/lis/raw-results", bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", UserAgent)
	for k, v := range c.authHeaders() {
		req.Header.Set(k, v)
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode == http.StatusNotFound {
		resp.Body.Close()
		return nil, ErrNotFound
	}
	if resp.StatusCode >= 400 {
		return nil, mapStatusError(resp.StatusCode, readBody(resp))
	}
	var out RawResultsResponse
	return &out, decodeJSON(resp, &out)
}

func (c *StaffClient) MoveRawResult(ctx context.Context, id string, body map[string]any) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/lis/raw-results/"+url.PathEscape(id)+"/move", c.authHeaders(), body, &raw)
	return raw, err
}

func (c *StaffClient) UnmatchRawResult(ctx context.Context, id string, body map[string]any) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/lis/raw-results/"+url.PathEscape(id)+"/unmatch", c.authHeaders(), body, &raw)
	return raw, err
}

func (c *MachineClient) PostRawResults(ctx context.Context, payload any) (json.RawMessage, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	var raw json.RawMessage
	_, err = c.signedDo(ctx, http.MethodPost, "/api/lis/v1/raw-results", body, "", &raw)
	return raw, err
}
