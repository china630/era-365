package relink

import (
	"encoding/json"
	"errors"
	"strings"
	"unicode/utf8"
)

var (
	ErrBadJSON = errors.New("bad_json")
	ErrReason  = errors.New("reason_required")
)

// RewritePayload changes the matched patient on an unsent outbox body.
// The original raw frame (raw.sha256 / lines) stays in place.
func RewritePayload(payload []byte, newRef, labOrderID string) ([]byte, string, error) {
	var body map[string]any
	if err := json.Unmarshal(payload, &body); err != nil || body == nil {
		return nil, "", ErrBadJSON
	}
	old := firstString(body, "patientRefCode", "patientIdRaw", "patientId")
	body["relinkFrom"] = old
	if newRef != "" {
		body["patientRefCode"] = newRef
		body["patientIdRaw"] = newRef
		if _, ok := body["patientId"]; ok {
			body["patientId"] = newRef
		}
	}
	if strings.TrimSpace(labOrderID) != "" {
		body["labOrderId"] = strings.TrimSpace(labOrderID)
	}
	out, err := json.Marshal(body)
	if err != nil {
		return nil, "", err
	}
	return out, old, nil
}

// RequireReason rejects an empty or too-short move reason.
func RequireReason(reason string) error {
	if utf8.RuneCountInString(strings.TrimSpace(reason)) < 3 {
		return ErrReason
	}
	return nil
}

func firstString(body map[string]any, keys ...string) string {
	for _, k := range keys {
		if s, ok := body[k].(string); ok && strings.TrimSpace(s) != "" {
			return strings.TrimSpace(s)
		}
	}
	return ""
}

// PayloadSHA reads raw.sha256 when the body is a raw-results envelope.
func PayloadSHA(payload []byte) string {
	var body struct {
		Raw struct {
			SHA string `json:"sha256"`
		} `json:"raw"`
	}
	if json.Unmarshal(payload, &body) != nil {
		return ""
	}
	return strings.TrimSpace(body.Raw.SHA)
}
