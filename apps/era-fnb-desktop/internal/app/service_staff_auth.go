package app

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"
)

type staffPinError struct {
	code string
}

func (e *staffPinError) Error() string { return e.code }

var errStaffSessionTransient = errors.New("staff_session_transient")

func parseStaffErrorCode(body []byte) string {
	var parsed struct {
		Error string `json:"error"`
		Code  string `json:"code"`
	}
	_ = json.Unmarshal(body, &parsed)
	code := strings.TrimSpace(parsed.Code)
	if code == "" {
		code = strings.TrimSpace(parsed.Error)
	}
	return code
}

// mapStaffPinHTTP maps auth errors for login/PIN attempts (not session validation).
func mapStaffPinHTTP(status int, body []byte) error {
	if status >= 500 {
		return errStaffSessionTransient
	}
	code := parseStaffErrorCode(body)
	switch {
	case status == 0:
		return errors.New("network")
	case status == http.StatusTooManyRequests, code == "PIN_LOCKED":
		return &staffPinError{code: "pin_locked"}
	case code == "TERMINAL_NO_OUTLET":
		return &staffPinError{code: "terminal_no_outlet"}
	case code == "FORBIDDEN":
		return &staffPinError{code: "forbidden"}
	case status == 401 && (code == "STAFF_REQUIRED" || code == ""):
		return &staffPinError{code: "session_expired"}
	case status == 401 || status == 403:
		return &staffPinError{code: "invalid_login_or_pin"}
	default:
		return &staffPinError{code: "invalid_login_or_pin"}
	}
}

// mapStaffSessionHTTP maps GET /staff/session responses (access removal ends the session).
func mapStaffSessionHTTP(status int, body []byte) error {
	if status >= 500 {
		return errStaffSessionTransient
	}
	code := parseStaffErrorCode(body)
	switch {
	case status == 0:
		return errors.New("network")
	case status == http.StatusTooManyRequests, code == "PIN_LOCKED":
		return errStaffSessionTransient
	case status == http.StatusUnauthorized, code == "STAFF_REQUIRED":
		return &staffPinError{code: "session_expired"}
	case status == http.StatusForbidden, code == "FORBIDDEN":
		return &staffPinError{code: "session_expired"}
	case code == "TERMINAL_NO_OUTLET", status == http.StatusBadRequest && code == "TERMINAL_NO_OUTLET":
		return &staffPinError{code: "session_expired"}
	default:
		if status >= 300 {
			return &staffPinError{code: "session_expired"}
		}
		return nil
	}
}

func staffSessionEnded(err error) bool {
	var pinErr *staffPinError
	if !errors.As(err, &pinErr) {
		return false
	}
	return pinErr.code == "session_expired"
}

func (s *Service) scheduleStaffSessionRevalidate() {
	parent := s.backgroundContext()
	if parent.Err() != nil {
		return
	}
	s.staffWatchWg.Add(1)
	go func() {
		defer s.staffWatchWg.Done()
		ctx, cancel := context.WithTimeout(parent, 15*time.Second)
		defer cancel()
		_ = s.restoreStaffSession(ctx)
	}()
}

func (s *Service) getDesktopJSON(
	ctx context.Context,
	endpoint, deviceToken, staffToken string,
	dest any,
) (int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return 0, err
	}
	if deviceToken != "" {
		req.Header.Set("Authorization", "Bearer "+deviceToken)
	}
	if staffToken != "" {
		req.Header.Set("X-Fnb-Staff", staffToken)
	}
	client := s.http
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return 0, errors.New("network")
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 300 {
		if staffToken != "" && (res.StatusCode == http.StatusUnauthorized || res.StatusCode == http.StatusForbidden) {
			s.scheduleStaffSessionRevalidate()
		}
		return res.StatusCode, mapStaffPinHTTP(res.StatusCode, body)
	}
	if dest != nil && len(body) > 0 {
		_ = json.Unmarshal(body, dest)
	}
	return res.StatusCode, nil
}

func (s *Service) postDesktopJSON(
	ctx context.Context,
	method, endpoint, deviceToken, staffToken string,
	payload any,
	dest any,
) (int, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return 0, err
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, strings.NewReader(string(raw)))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	if deviceToken != "" {
		req.Header.Set("Authorization", "Bearer "+deviceToken)
	}
	if staffToken != "" {
		req.Header.Set("X-Fnb-Staff", staffToken)
	}
	client := s.http
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return 0, errors.New("network")
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 300 {
		if staffToken != "" && (res.StatusCode == http.StatusUnauthorized || res.StatusCode == http.StatusForbidden) {
			s.scheduleStaffSessionRevalidate()
		}
		return res.StatusCode, mapStaffPinHTTP(res.StatusCode, body)
	}
	if dest != nil && len(body) > 0 {
		_ = json.Unmarshal(body, dest)
	}
	return res.StatusCode, nil
}

func (s *Service) getStaffSessionJSON(
	ctx context.Context,
	endpoint, deviceToken, staffToken string,
	dest any,
) (int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return 0, err
	}
	if deviceToken != "" {
		req.Header.Set("Authorization", "Bearer "+deviceToken)
	}
	if staffToken != "" {
		req.Header.Set("X-Fnb-Staff", staffToken)
	}
	client := s.http
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return 0, errors.New("network")
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 300 {
		return res.StatusCode, mapStaffSessionHTTP(res.StatusCode, body)
	}
	if dest != nil && len(body) > 0 {
		_ = json.Unmarshal(body, dest)
	}
	return res.StatusCode, nil
}

func (s *Service) registrationStaffToken() string {
	dev, _ := s.secrets.Load()
	if dev.SetupStaffToken != "" {
		return dev.SetupStaffToken
	}
	return dev.StaffToken
}

func (s *Service) nextStaffSessionGen() uint64 {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.staffSessionGen++
	return s.staffSessionGen
}

func (s *Service) clearStaffPinSessionLocked(reason string) {
	dev, _ := s.secrets.Load()
	dev.StaffToken = ""
	_ = s.secrets.Save(dev)
	s.staffName = ""
	s.staffRole = ""
	s.permissions = nil
	s.managerOK = false
	s.staffAuthError = reason
	s.remoteKds = nil
	s.kitchenAlert = ""
	s.policy.OutletName = ""
	s.stopKitchenStreamLocked()
	s.clearCachedStaffIdentity()
}

func normalizeStaffDisplayName(name, role string) string {
	name = strings.TrimSpace(name)
	if name != "" {
		return name
	}
	role = strings.TrimSpace(role)
	if role != "" {
		return role
	}
	return "Staff"
}

func (s *Service) applyStaffSessionLocked(name, role string, permissions []string) {
	name = normalizeStaffDisplayName(name, role)
	role = strings.TrimSpace(role)
	s.staffName = name
	s.staffRole = role
	s.permissions = append([]string(nil), permissions...)
	s.staffAuthError = ""
	s.persistStaffIdentityLocked(name, role, permissions)
}

func (s *Service) runStaffSessionWatch(ctx context.Context) {
	ticker := time.NewTicker(90 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			_ = s.restoreStaffSession(ctx)
		}
	}
}

// SyncStaffSession is safe to call from the UI loop (no-op when offline/transient errors).
func (s *Service) SyncStaffSession(ctx context.Context) error {
	return s.restoreStaffSession(ctx)
}

// RestoreStaffSession validates the saved PIN session (Refresh and startup).
func (s *Service) RestoreStaffSession(ctx context.Context) error {
	return s.restoreStaffSession(ctx)
}

func (s *Service) restoreStaffSession(ctx context.Context) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	staffTok := dev.StaffToken
	gen := s.staffSessionGen
	s.mu.Unlock()
	if base == "" || dev.Token == "" || staffTok == "" {
		return nil
	}
	var parsed struct {
		User struct {
			FullName    string   `json:"fullName"`
			Role        string   `json:"role"`
			Permissions []string `json:"permissions"`
		} `json:"user"`
	}
	_, err := s.getStaffSessionJSON(ctx, base+"/api/fnb/desktop/v1/staff/session", dev.Token, staffTok, &parsed)
	s.mu.Lock()
	defer s.mu.Unlock()
	devNow, _ := s.secrets.Load()
	if gen != s.staffSessionGen || devNow.StaffToken == "" || devNow.StaffToken != staffTok {
		return nil
	}
	if err != nil {
		if errors.Is(err, errStaffSessionTransient) || err.Error() == "network" {
			return errStaffSessionTransient
		}
		if staffSessionEnded(err) {
			s.clearStaffPinSessionLocked("session_expired")
			return err
		}
		return err
	}
	if strings.TrimSpace(parsed.User.Role) == "" && strings.TrimSpace(parsed.User.FullName) == "" {
		s.clearStaffPinSessionLocked("session_expired")
		return &staffPinError{code: "session_expired"}
	}
	s.applyStaffSessionLocked(parsed.User.FullName, parsed.User.Role, parsed.User.Permissions)
	return nil
}

// StaffPinLogin opens a desktop PIN staff session for the bound outlet.
func (s *Service) StaffPinLogin(ctx context.Context, login, pin string) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	if base == "" || dev.Token == "" {
		return errors.New("not_approved")
	}
	var parsed struct {
		Token string `json:"token"`
		User  struct {
			FullName    string   `json:"fullName"`
			Role        string   `json:"role"`
			Permissions []string `json:"permissions"`
		} `json:"user"`
	}
	_, err := s.postDesktopJSON(ctx, http.MethodPost, base+"/api/fnb/desktop/v1/pin", dev.Token, "", map[string]string{
		"login": strings.TrimSpace(login),
		"pin":   pin,
	}, &parsed)
	if err != nil {
		return err
	}
	if parsed.Token == "" {
		return &staffPinError{code: "invalid_login_or_pin"}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.staffSessionGen++
	dev, _ = s.secrets.Load()
	dev.StaffToken = parsed.Token
	_ = s.secrets.Save(dev)
	s.applyStaffSessionLocked(parsed.User.FullName, parsed.User.Role, parsed.User.Permissions)
	s.managerOK = false
	return nil
}

// StaffName returns the signed-in employee name for the header bar.
func (s *Service) StaffName() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.staffName
}