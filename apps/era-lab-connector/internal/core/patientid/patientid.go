package patientid

import (
	"regexp"
	"strings"
	"sync/atomic"
)

// minSignificantDigits is the configured floor for a real patient id.
// 0 means the built-in default (3). Settings call SetMinSignificant.
var minSignificantDigits atomic.Int32

// SetMinSignificant stores the tenant/install floor. Values below 1 use the default.
func SetMinSignificant(n int) {
	if n < 1 {
		n = defaultMinSignificant
	}
	minSignificantDigits.Store(int32(n))
}

// MinSignificant returns the active floor (default 3).
func MinSignificant() int {
	n := int(minSignificantDigits.Load())
	if n < 1 {
		return defaultMinSignificant
	}
	return n
}

const defaultMinSignificant = 3

type Status string

const (
	OK      Status = "ok"
	Absent  Status = "absent"
	Invalid Status = "invalid"
)

type Rule struct {
	Digits         int
	AcceptPrefix   bool
	MinSignificant int // 0 uses MinSignificant()
}

func DefaultRule() Rule { return Rule{Digits: 6, AcceptPrefix: true} }

// Normalize implements default rule (6 digits, optional P/P-).
func Normalize(raw string) (canon string, st Status) {
	return NormalizeWith(DefaultRule(), raw)
}

func NormalizeWith(rule Rule, raw string) (canon string, st Status) {
	if rule.Digits < 4 {
		rule.Digits = 6
	}
	s := strings.TrimSpace(raw)
	s = strings.TrimRight(s, "\x00")
	s = strings.TrimSpace(s)
	if s == "" {
		return "", Absent
	}
	if rule.AcceptPrefix {
		upper := strings.ToUpper(s)
		if strings.HasPrefix(upper, "P-") {
			s = s[2:]
		} else if len(s) > 1 && (s[0] == 'P' || s[0] == 'p') && s[1] >= '0' && s[1] <= '9' {
			s = s[1:]
		}
		s = strings.TrimSpace(s)
	}
	if s == "" {
		return "", Invalid
	}
	if !digitRE.MatchString(s) {
		return "", Invalid
	}
	minSig := rule.MinSignificant
	if minSig <= 0 {
		minSig = MinSignificant()
	}
	if SignificantDigits(s) < minSig {
		return "", Absent
	}
	if len(s) > rule.Digits {
		return "", Invalid
	}
	if len(s) < rule.Digits {
		s = strings.Repeat("0", rule.Digits-len(s)) + s
	}
	return s, OK
}

var digitRE = regexp.MustCompile(`^[0-9]+$`)

// SignificantDigits counts digits after dropping leading zeros. "1" and "0001" are 1.
func SignificantDigits(raw string) int {
	s := strings.TrimSpace(raw)
	s = strings.TrimLeft(s, "0")
	return len(s)
}

// TooShort reports a numeric id under the active significant-digit floor.
func TooShort(raw string) bool {
	s, ok := digitBody(raw)
	if !ok {
		return false
	}
	return SignificantDigits(s) < MinSignificant()
}

func digitBody(raw string) (string, bool) {
	s := strings.TrimSpace(raw)
	upper := strings.ToUpper(s)
	if strings.HasPrefix(upper, "P-") {
		s = strings.TrimSpace(s[2:])
	} else if len(s) > 1 && (s[0] == 'P' || s[0] == 'p') && s[1] >= '0' && s[1] <= '9' {
		s = s[1:]
	}
	if s == "" || !digitRE.MatchString(s) {
		return "", false
	}
	return s, true
}

// DisplayP formats canon as ERA-style P-002683.
func DisplayP(canon string) string {
	if canon == "" {
		return ""
	}
	return "P-" + canon
}
