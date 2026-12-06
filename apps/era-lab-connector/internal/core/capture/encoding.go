package capture

import (
	"strings"
	"unicode/utf8"
)

type Encoding string

const (
	EncLatin1  Encoding = "latin1"
	EncUTF8    Encoding = "utf-8"
	EncWin1252 Encoding = "windows-1252"
)

func DecodeText(raw []byte, enc Encoding) string {
	switch enc {
	case EncLatin1, EncWin1252:
		return decodeSingleByte(raw)
	default:
		if utf8.Valid(raw) {
			return string(raw)
		}
		// Mindray/ASTM often send Latin-1 µ (0xB5) in UTF-8-labelled frames.
		if dec := decodeSingleByte(raw); !strings.ContainsRune(dec, '\uFFFD') {
			return dec
		}
		var b strings.Builder
		for len(raw) > 0 {
			r, size := utf8.DecodeRune(raw)
			if r == utf8.RuneError && size == 1 {
				b.WriteRune('\uFFFD')
				raw = raw[1:]
				continue
			}
			b.WriteRune(r)
			raw = raw[size:]
		}
		return b.String()
	}
}

func decodeSingleByte(raw []byte) string {
	runes := make([]rune, len(raw))
	for i, b := range raw {
		runes[i] = rune(b)
	}
	return string(runes)
}

// NormalizeUnitMicro maps u/µ/μ to canonical µ for display.
func NormalizeUnitMicro(unit string) string {
	if unit == "" {
		return unit
	}
	u := strings.TrimSpace(unit)
	u = strings.ReplaceAll(u, "umol", "µmol")
	u = strings.ReplaceAll(u, "μmol", "µmol")
	u = strings.ReplaceAll(u, "umol/L", "µmol/L")
	u = strings.ReplaceAll(u, "μmol/L", "µmol/L")
	if strings.Contains(u, "\u00B5") || strings.Contains(u, "\u03BC") {
		u = strings.ReplaceAll(u, "\u00B5", "µ")
		u = strings.ReplaceAll(u, "\u03BC", "µ")
	}
	return u
}
