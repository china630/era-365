package app

import (
	"encoding/json"
	"strings"
)

const (
	standaloneAuthHeader = "X-Era-Standalone-Auth"
	desktopUserAgent     = "era-fnb-desktop"
)

// loginUserFields are staff profile fields after a successful login.
type loginUserFields struct {
	FullName    string
	Login       string
	Permissions []string
}

func staffLoginRequestHeaders() map[string]string {
	return map[string]string{
		"Accept":                "application/json",
		standaloneAuthHeader:    "1",
		"User-Agent":            desktopUserAgent,
	}
}

// parseStaffLoginResponse accepts Nest flat JSON or Next BFF `{ authenticated, user, token, data }`.
func parseStaffLoginResponse(raw []byte) (token string, user loginUserFields, ok bool) {
	if len(raw) == 0 {
		return "", loginUserFields{}, false
	}
	var flat struct {
		Token       string          `json:"token"`
		AccessToken string          `json:"accessToken"`
		User        json.RawMessage `json:"user"`
	}
	if err := json.Unmarshal(raw, &flat); err != nil {
		return "", loginUserFields{}, false
	}
	var envelope struct {
		Authenticated bool            `json:"authenticated"`
		Token         string          `json:"token"`
		AccessToken   string          `json:"accessToken"`
		User          json.RawMessage `json:"user"`
		Data          json.RawMessage `json:"data"`
	}
	_ = json.Unmarshal(raw, &envelope)

	token = firstNonEmpty(
		flat.Token,
		flat.AccessToken,
		envelope.Token,
		envelope.AccessToken,
	)
	userRaw := flat.User
	if len(userRaw) == 0 {
		userRaw = envelope.User
	}
	if len(userRaw) == 0 && len(envelope.Data) > 0 {
		var nested struct {
			Token       string          `json:"token"`
			AccessToken string          `json:"accessToken"`
			User        json.RawMessage `json:"user"`
		}
		if json.Unmarshal(envelope.Data, &nested) == nil {
			if token == "" {
				token = firstNonEmpty(nested.Token, nested.AccessToken)
			}
			if len(userRaw) == 0 {
				userRaw = nested.User
			}
		}
	}
	user = parseLoginUserJSON(userRaw)
	if envelope.Authenticated && token == "" {
		return "", loginUserFields{}, false
	}
	if token == "" {
		return "", loginUserFields{}, false
	}
	return token, user, true
}

func parseLoginUserJSON(raw json.RawMessage) loginUserFields {
	if len(raw) == 0 {
		return loginUserFields{}
	}
	var u struct {
		FullName    string   `json:"fullName"`
		Login       string   `json:"login"`
		Permissions []string `json:"permissions"`
	}
	if json.Unmarshal(raw, &u) != nil {
		return loginUserFields{}
	}
	return loginUserFields{
		FullName:    strings.TrimSpace(u.FullName),
		Login:       strings.TrimSpace(u.Login),
		Permissions: append([]string(nil), u.Permissions...),
	}
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}