package eraapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
)

func (c *StaffClient) PostSendPanels(ctx context.Context, patientRef string, body map[string]any) (json.RawMessage, error) {
	var raw json.RawMessage
	path := "/api/lis/patients/" + url.PathEscape(patientRef) + "/send"
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+path, c.authHeaders(), body, &raw)
	return raw, err
}

func (c *StaffClient) PostCorrectPanelResult(ctx context.Context, patientRef string, body map[string]any) (json.RawMessage, error) {
	var raw json.RawMessage
	path := "/api/lis/patients/" + url.PathEscape(patientRef) + "/correct"
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+path, c.authHeaders(), body, &raw)
	return raw, err
}
