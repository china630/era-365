package app

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"era/desktop-shell/eraapi"
)

type staffPinError struct {
	code string
}

func (e *staffPinError) Error() string { return e.code }

func mapStaffPinHTTP(status int, body []byte) error {
	var parsed struct {
		Error string `json:"error"`
	}
	_ = json.Unmarshal(body, &parsed)
	code := parsed.Error
	switch {
	case status == 0:
		return errors.New("network")
	case code == "PIN_LOCKED":
		return &staffPinError{code: "pin_locked"}
	case code == "TERMINAL_NO_OUTLET":
		return &staffPinError{code: "terminal_no_outlet"}
	case code == "FORBIDDEN":
		return &staffPinError{code: "forbidden"}
	case status == 401 && code == "STAFF_REQUIRED":
		return &staffPinError{code: "session_expired"}
	case status >= 500:
		return &staffPinError{code: "server_error"}
	case status == 401 || status == 403:
		return &staffPinError{code: "invalid_login_or_pin"}
	default:
		return &staffPinError{code: "invalid_login_or_pin"}
	}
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
		return 0, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 300 {
		return res.StatusCode, mapStaffPinHTTP(res.StatusCode, body)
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
	dev, _ = s.secrets.Load()
	dev.StaffToken = parsed.Token
	s.staffName = parsed.User.FullName
	s.permissions = parsed.User.Permissions
	s.managerOK = false
	_ = s.secrets.Save(dev)
	return nil
}

// RestoreStaffSession validates a persisted PIN session against the server.
func (s *Service) RestoreStaffSession(ctx context.Context) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	staffTok := dev.StaffToken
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
	_, err := eraapi.GetJSON(ctx, s.http, base+"/api/fnb/desktop/v1/staff/session", dev.Token, staffTok, &parsed)
	if err != nil {
		s.mu.Lock()
		dev, _ = s.secrets.Load()
		dev.StaffToken = ""
		s.staffName = ""
		s.permissions = nil
		_ = s.secrets.Save(dev)
		s.mu.Unlock()
		return &staffPinError{code: "session_expired"}
	}
	s.mu.Lock()
	s.staffName = parsed.User.FullName
	s.permissions = parsed.User.Permissions
	s.mu.Unlock()
	return nil
}

// StaffName returns the signed-in employee name for the header bar.
func (s *Service) StaffName() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.staffName
}