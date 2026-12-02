package eraapi

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
)

type StaffClient struct {
	BaseURL      string
	Token        string
	CookieName   string
	HTTP         *http.Client
	AllowHTTPLoc bool
}

func NewStaffClient(base, token string) *StaffClient {
	return &StaffClient{
		BaseURL:    normalizeBase(base),
		Token:      token,
		CookieName: "era_session",
		HTTP:       defaultHTTP(),
	}
}

type LoginUser struct {
	ID             string `json:"id"`
	Login          string `json:"login"`
	FullName       string `json:"fullName"`
	Role           string `json:"role"`
	OrganizationID string `json:"organizationId"`
}

type LoginResult struct {
	User           LoginUser `json:"user"`
	Token          string    `json:"token"`
	EnabledPresets []string  `json:"enabledPresets"`
}

type MeResult struct {
	ID               string   `json:"id"`
	Login            string   `json:"login"`
	FullName         string   `json:"fullName"`
	Role             string   `json:"role"`
	StaffKind        string   `json:"staffKind"`
	Permissions      []string `json:"permissions"`
	OrganizationID   string   `json:"organizationId"`
	OrganizationName string   `json:"organizationName"`
}

func (c *StaffClient) authHeaders() map[string]string {
	h := map[string]string{}
	if c.Token != "" {
		h["Authorization"] = "Bearer " + c.Token
	}
	return h
}

func (c *StaffClient) Login(ctx context.Context, login, password, orgNo string) (*LoginResult, error) {
	var out LoginResult
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/auth/login", nil, map[string]string{
		"login":    login,
		"password": password,
		"orgNo":    orgNo,
	}, &out)
	if err != nil {
		return nil, err
	}
	if out.Token == "" {
		return nil, fmt.Errorf("%w: empty token", ErrUnauthorized)
	}
	c.Token = out.Token
	return &out, nil
}

func (c *StaffClient) Me(ctx context.Context) (*MeResult, error) {
	var out MeResult
	if err := doJSON(ctx, c.HTTP, http.MethodGet, c.BaseURL+"/api/auth/me", c.authHeaders(), nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// RefreshSession calls refresh-permissions and extracts JWT from Set-Cookie.
func (c *StaffClient) RefreshSession(ctx context.Context) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/api/auth/session/refresh-permissions", nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("User-Agent", UserAgent)
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return "", fmt.Errorf("%w: %v", ErrNetwork, err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 400 {
		return "", mapStatusError(resp.StatusCode, body)
	}
	name := c.CookieName
	if name == "" {
		name = "era_session"
	}
	for _, ck := range resp.Cookies() {
		if ck.Name == name && ck.Value != "" {
			c.Token = ck.Value
			return ck.Value, nil
		}
	}
	// Some stacks may echo token in Set-Cookie raw without parsing — scan header.
	for _, sc := range resp.Header.Values("Set-Cookie") {
		if tok := cookieValue(sc, name); tok != "" {
			c.Token = tok
			return tok, nil
		}
	}
	return "", fmt.Errorf("%w: refresh cookie missing", ErrUnauthorized)
}

func cookieValue(setCookie, name string) string {
	parts := strings.Split(setCookie, ";")
	if len(parts) == 0 {
		return ""
	}
	kv := strings.SplitN(strings.TrimSpace(parts[0]), "=", 2)
	if len(kv) != 2 || kv[0] != name {
		return ""
	}
	return kv[1]
}

type LabOrdersFilter struct {
	Page          int    `json:"page"`
	PageSize      int    `json:"pageSize"`
	Status        string `json:"status"`
	DateFrom      string `json:"dateFrom"`
	DateTo        string `json:"dateTo"`
	Q             string `json:"q"`
	Sort          string `json:"sort"`
	SortDir       string `json:"sortDir"`
	IncludeCancel bool   `json:"includeCancelled"`
	CriticalOnly  bool   `json:"criticalOnly"`
	Kinds         string `json:"kinds"`
	Unclassified  bool   `json:"unclassified"`
	Room          string `json:"room"`
	Modality      string `json:"modality"`
}

type LabOrdersPage struct {
	Data     json.RawMessage `json:"data"`
	Total    int             `json:"total"`
	Page     int             `json:"page"`
	PageSize int             `json:"pageSize"`
}

func (c *StaffClient) ListLabOrders(ctx context.Context, f LabOrdersFilter) (*LabOrdersPage, error) {
	q := url.Values{}
	if f.Kinds == "" {
		f.Kinds = "lab_panel"
	}
	q.Set("kinds", f.Kinds)
	if f.Unclassified {
		q.Set("unclassified", "true")
	}
	if f.Page > 0 {
		q.Set("page", strconv.Itoa(f.Page))
	}
	ps := f.PageSize
	if ps <= 0 {
		ps = 25
	}
	if ps > 100 {
		ps = 100
	}
	q.Set("pageSize", strconv.Itoa(ps))
	if f.Status != "" {
		q.Set("status", f.Status)
	}
	if f.DateFrom != "" {
		q.Set("dateFrom", f.DateFrom)
	}
	if f.DateTo != "" {
		q.Set("dateTo", f.DateTo)
	}
	if f.Q != "" {
		q.Set("q", f.Q)
	}
	if f.Sort != "" {
		q.Set("sort", f.Sort)
	}
	if f.SortDir != "" {
		q.Set("sortDir", f.SortDir)
	}
	if f.IncludeCancel {
		q.Set("includeCancelled", "true")
	}
	if f.CriticalOnly {
		q.Set("criticalOnly", "true")
	}
	if f.Room != "" {
		q.Set("room", f.Room)
	}
	if f.Modality != "" {
		q.Set("modality", f.Modality)
	}
	var out LabOrdersPage
	err := doJSON(ctx, c.HTTP, http.MethodGet, c.BaseURL+"/api/lab-orders?"+q.Encode(), c.authHeaders(), nil, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *StaffClient) GetLabOrder(ctx context.Context, id string) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodGet, c.BaseURL+"/api/lab-orders/"+url.PathEscape(id), c.authHeaders(), nil, &raw)
	return raw, err
}

func (c *StaffClient) Collect(ctx context.Context, id string, print bool) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/lab-orders/"+url.PathEscape(id)+"/collect", c.authHeaders(), map[string]any{"print": print}, &raw)
	return raw, err
}

func (c *StaffClient) ListSpecimens(ctx context.Context, id string) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodGet, c.BaseURL+"/api/lab-orders/"+url.PathEscape(id)+"/specimens", c.authHeaders(), nil, &raw)
	return raw, err
}

func (c *StaffClient) WriteResults(ctx context.Context, id string, lines []map[string]any) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/lab-orders/"+url.PathEscape(id)+"/results", c.authHeaders(), map[string]any{"lines": lines}, &raw)
	return raw, err
}

func (c *StaffClient) Publish(ctx context.Context, id string) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/lab-orders/"+url.PathEscape(id)+"/publish", c.authHeaders(), map[string]any{}, &raw)
	return raw, err
}

func (c *StaffClient) Complete(ctx context.Context, id string) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/lab-orders/"+url.PathEscape(id)+"/complete", c.authHeaders(), nil, &raw)
	return raw, err
}

func (c *StaffClient) ListLabs(ctx context.Context) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodGet, c.BaseURL+"/api/admin/lis-connectors", c.authHeaders(), nil, &raw)
	return raw, err
}

func (c *StaffClient) CreateLab(ctx context.Context, name string) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/admin/lis-connectors", c.authHeaders(), map[string]string{"name": name}, &raw)
	return raw, err
}

func (c *StaffClient) CreateDeviceFromTemplate(ctx context.Context, body map[string]any) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/admin/lis-profile-templates/create-device", c.authHeaders(), body, &raw)
	return raw, err
}

func (c *StaffClient) ListProfileTemplates(ctx context.Context) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodGet, c.BaseURL+"/api/admin/lis-profile-templates", c.authHeaders(), nil, &raw)
	return raw, err
}

func (c *StaffClient) RevokeLab(ctx context.Context, id string) error {
	return doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/admin/lis-connectors/"+url.PathEscape(id)+"/revoke", c.authHeaders(), nil, nil)
}

func (c *StaffClient) ReissuePairingCode(ctx context.Context, id string) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost, c.BaseURL+"/api/admin/lis-connectors/"+url.PathEscape(id)+"/pairing-code", c.authHeaders(), nil, &raw)
	return raw, err
}

func (c *StaffClient) ImportDevices(ctx context.Context, connectorID string, listeners []map[string]any) (json.RawMessage, error) {
	var raw json.RawMessage
	err := doJSON(ctx, c.HTTP, http.MethodPost,
		c.BaseURL+"/api/admin/lis-connectors/"+url.PathEscape(connectorID)+"/import-devices",
		c.authHeaders(), map[string]any{"listeners": listeners}, &raw)
	return raw, err
}

// PingLoginEndpoint hits GET /api/auth/login for network indicator (no auth).
func (c *StaffClient) PingLoginEndpoint(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.BaseURL+"/api/auth/login", nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", UserAgent)
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return fmt.Errorf("%w: %v", ErrNetwork, err)
	}
	defer resp.Body.Close()
	io.Copy(io.Discard, resp.Body)
	if resp.StatusCode >= 500 {
		return ErrNetwork
	}
	return nil
}
