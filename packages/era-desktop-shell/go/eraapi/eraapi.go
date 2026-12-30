// Package eraapi is the desktop control-plane and satellite HTTP client.
package eraapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// ResolveKind classifies a control-plane answer for the UI.
type ResolveKind string

const (
	ResolveOK          ResolveKind = "ok"
	ResolveSuspended   ResolveKind = "suspended"
	ResolveRateLimited ResolveKind = "rate_limited"
	ResolveNotFound    ResolveKind = "not_found"
	ResolveNetwork     ResolveKind = "network"
)

// ResolveResult is the org-code lookup. BaseURL is set only on success.
type ResolveResult struct {
	Kind       ResolveKind
	BaseURL    string
	RetryAfter string
}

// Resolve calls GET {controlPlane}/v1/connector/resolve?orgCode&product.
func Resolve(ctx context.Context, client *http.Client, controlPlane, orgCode, product string) (ResolveResult, error) {
	if client == nil {
		client = http.DefaultClient
	}
	u, err := url.Parse(strings.TrimRight(controlPlane, "/") + "/v1/connector/resolve")
	if err != nil {
		return ResolveResult{Kind: ResolveNetwork}, err
	}
	q := u.Query()
	q.Set("orgCode", orgCode)
	if strings.TrimSpace(product) != "" {
		q.Set("product", product)
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return ResolveResult{Kind: ResolveNetwork}, err
	}
	res, err := client.Do(req)
	if err != nil {
		return ResolveResult{Kind: ResolveNetwork}, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	switch res.StatusCode {
	case http.StatusOK:
		var parsed struct {
			BaseURL string `json:"baseUrl"`
		}
		if err := json.Unmarshal(body, &parsed); err != nil || parsed.BaseURL == "" {
			return ResolveResult{Kind: ResolveNetwork}, errors.New("resolve response missing baseUrl")
		}
		return ResolveResult{Kind: ResolveOK, BaseURL: parsed.BaseURL}, nil
	case http.StatusForbidden:
		return ResolveResult{Kind: ResolveSuspended}, nil
	case http.StatusTooManyRequests:
		return ResolveResult{Kind: ResolveRateLimited, RetryAfter: res.Header.Get("Retry-After")}, nil
	case http.StatusNotFound:
		return ResolveResult{Kind: ResolveNotFound}, nil
	default:
		return ResolveResult{Kind: ResolveNetwork}, fmt.Errorf("resolve status %d", res.StatusCode)
	}
}

// RegisterBody is the desktop register payload.
type RegisterBody struct {
	InstallID   string `json:"installId"`
	Name        string `json:"name"`
	OutletID    string `json:"outletId"`
	Hostname    string `json:"hostname"`
	AppVersion  string `json:"appVersion"`
	Fingerprint string `json:"machineFingerprint"`
}

// RegisterResponse is the server answer. Token is empty until approval.
type RegisterResponse struct {
	DeviceID    string `json:"deviceId"`
	Status      string `json:"status"`
	ClaimSecret string `json:"claimSecret"`
}

// PostJSON sends a bearer JSON request and decodes the body when status is 2xx.
func PostJSON(ctx context.Context, client *http.Client, endpoint, bearer string, payload any, dest any) (int, error) {
	return PostJSONHeaders(ctx, client, endpoint, bearer, nil, payload, dest)
}

// PostJSONHeaders is PostJSON with extra request headers (standalone auth, product UA, etc.).
func PostJSONHeaders(ctx context.Context, client *http.Client, endpoint, bearer string, extra map[string]string, payload any, dest any) (int, error) {
	return doJSON(ctx, client, http.MethodPost, endpoint, bearer, "", extra, payload, dest)
}

// GetJSON sends a bearer GET. claim is the optional X-Fnb-Claim header.
func GetJSON(ctx context.Context, client *http.Client, endpoint, bearer, claim string, dest any) (int, error) {
	return doJSON(ctx, client, http.MethodGet, endpoint, bearer, claim, nil, nil, dest)
}

// GetJSONWithStaff sends a bearer GET with optional X-Fnb-Staff (desktop PIN session).
func GetJSONWithStaff(ctx context.Context, client *http.Client, endpoint, bearer, staffToken string, dest any) (int, error) {
	extra := map[string]string{}
	if staffToken != "" {
		extra["X-Fnb-Staff"] = staffToken
	}
	return doJSON(ctx, client, http.MethodGet, endpoint, bearer, "", extra, nil, dest)
}

func doJSON(ctx context.Context, client *http.Client, method, endpoint, bearer, claim string, extra map[string]string, payload any, dest any) (int, error) {
	if client == nil {
		client = http.DefaultClient
	}
	var body io.Reader
	if payload != nil {
		b, err := json.Marshal(payload)
		if err != nil {
			return 0, err
		}
		body = strings.NewReader(string(b))
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, body)
	if err != nil {
		return 0, err
	}
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	if claim != "" {
		req.Header.Set("X-Fnb-Claim", claim)
	}
	for k, v := range extra {
		if strings.TrimSpace(k) != "" && v != "" {
			req.Header.Set(k, v)
		}
	}
	res, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if res.StatusCode >= 300 {
		return res.StatusCode, fmt.Errorf("http %d", res.StatusCode)
	}
	if dest != nil && len(raw) > 0 {
		if err := json.Unmarshal(raw, dest); err != nil {
			return res.StatusCode, err
		}
	}
	return res.StatusCode, nil
}

// HumanWait formats a Retry-After seconds value for the UI. Non-numeric values pass through.
func HumanWait(retryAfter string, now time.Time) string {
	retryAfter = strings.TrimSpace(retryAfter)
	if retryAfter == "" {
		return ""
	}
	return retryAfter
}
