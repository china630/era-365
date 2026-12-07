package labmap

import (
	"os"
	"strings"
	"sync"

	"gopkg.in/yaml.v3"
)

type Rule struct {
	Device string `yaml:"device" json:"device"`
	Match  string `yaml:"match,omitempty" json:"match,omitempty"`
	Code   string `yaml:"code,omitempty" json:"code,omitempty"`
	ERA    string `yaml:"era" json:"era"`
}

type IgnoreRule struct {
	Device string `yaml:"device" json:"device"`
	Match  string `yaml:"match" json:"match"`
}

type File struct {
	Rules  []Rule       `yaml:"rules"`
	Ignore []IgnoreRule `yaml:"ignore"`
}

type Mapper struct {
	mu       sync.RWMutex
	user     File
	userPath string
}

func New(userPath string) *Mapper {
	m := &Mapper{userPath: userPath}
	_ = m.Reload()
	return m
}

func (m *Mapper) Reload() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.user = File{}
	if m.userPath == "" {
		return nil
	}
	b, err := os.ReadFile(m.userPath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	return yaml.Unmarshal(b, &m.user)
}

func (m *Mapper) SaveRule(r Rule) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	found := false
	for i := range m.user.Rules {
		if strings.EqualFold(m.user.Rules[i].Device, r.Device) &&
			((r.Match != "" && strings.EqualFold(m.user.Rules[i].Match, r.Match)) ||
				(r.Code != "" && m.user.Rules[i].Code == r.Code)) {
			m.user.Rules[i] = r
			found = true
			break
		}
	}
	if !found {
		m.user.Rules = append(m.user.Rules, r)
	}
	return m.persistLocked()
}

func (m *Mapper) DeleteRule(device, match, code string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := m.user.Rules[:0]
	for _, r := range m.user.Rules {
		if strings.EqualFold(r.Device, device) &&
			((match != "" && strings.EqualFold(r.Match, match)) || (code != "" && r.Code == code)) {
			continue
		}
		out = append(out, r)
	}
	m.user.Rules = out
	return m.persistLocked()
}

func (m *Mapper) Rules() []Rule {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]Rule, len(m.user.Rules))
	copy(out, m.user.Rules)
	return out
}

func (m *Mapper) persistLocked() error {
	if m.userPath == "" {
		return nil
	}
	b, err := yaml.Marshal(&m.user)
	if err != nil {
		return err
	}
	tmp := m.userPath + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, m.userPath)
}

type Outcome struct {
	ERA     string
	Ignored bool
	Unknown bool
}

func NormalizeName(s string) string {
	s = strings.TrimSpace(s)
	s = strings.Join(strings.Fields(s), " ")
	// strip method suffix in parentheses
	if i := strings.LastIndex(s, "("); i > 0 && strings.HasSuffix(s, ")") {
		s = strings.TrimSpace(s[:i])
	}
	return strings.ToLower(s)
}

func (m *Mapper) Map(device, name, code string) Outcome {
	device = strings.ToLower(strings.TrimSpace(device))
	norm := NormalizeName(name)
	code = strings.TrimSpace(code)

	m.mu.RLock()
	user := m.user
	m.mu.RUnlock()

	for _, ig := range user.Ignore {
		if deviceMatch(ig.Device, device) && NormalizeName(ig.Match) == norm {
			return Outcome{Ignored: true}
		}
	}
	for _, r := range user.Rules {
		if !deviceMatch(r.Device, device) {
			continue
		}
		if r.Code != "" && r.Code == code {
			return Outcome{ERA: r.ERA}
		}
		if r.Match != "" && NormalizeName(r.Match) == norm {
			return Outcome{ERA: r.ERA}
		}
	}
	// Mapping lives on the server (LisCodeMap, cached in the connector).
	// No builtin analyte rules and no identity fallback.
	return Outcome{Unknown: true}
}

func deviceMatch(ruleDevice, device string) bool {
	return ruleDevice == "" || strings.EqualFold(ruleDevice, device)
}
