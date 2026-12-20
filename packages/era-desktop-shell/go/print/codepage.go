package print

import (
	"fmt"
	"strings"
)

// CP857 maps Azerbaijani/Turkish letters that the page actually contains.
// Schwa (ə/Ə) is absent and uses the bitmap fallback.
var cp857 = map[rune]byte{
	'Ç': 0x80, 'ü': 0x81, 'ç': 0x87, 'ı': 0x8D, 'ö': 0x94,
	'İ': 0x98, 'Ö': 0x99, 'Ü': 0x9A, 'Ş': 0x9E, 'ş': 0x9F,
	'Ğ': 0xA6, 'ğ': 0xA7,
}

// WPC1254 is Windows-1254 (Turkish). Schwa is absent.
var wpc1254 = map[rune]byte{
	'Ç': 0xC7, 'ü': 0xFC, 'ç': 0xE7, 'ı': 0xFD, 'ö': 0xF6,
	'İ': 0xDD, 'Ö': 0xD6, 'Ü': 0xDC, 'Ş': 0xDE, 'ş': 0xFE,
	'Ğ': 0xD0, 'ğ': 0xF0,
}

// Encode maps text for a code page. Runes missing from the page become an
// ESC/POS raster glyph (GS v 0). UTF-8 and an empty page keep the original bytes.
// The pilot printer model and its page stay TODO(verify).
func Encode(text, page string) []byte {
	if strings.EqualFold(page, "UTF-8") || page == "" {
		return []byte(text)
	}
	table := cp857
	if strings.EqualFold(page, "WPC1254") || strings.EqualFold(page, "CP1254") {
		table = wpc1254
	}
	var out []byte
	for _, r := range text {
		if r < 128 {
			out = append(out, byte(r))
			continue
		}
		if b, ok := table[r]; ok {
			out = append(out, b)
			continue
		}
		out = append(out, rasterGlyph(r)...)
	}
	return out
}

// rasterGlyph emits GS v 0 for one 8x8 cell. The pattern is a stable fallback,
// not a font from the pilot printer.
func rasterGlyph(r rune) []byte {
	_ = r
	// 8 dots wide, 8 dots tall, one byte per row.
	glyph := []byte{0x3C, 0x42, 0x81, 0x81, 0x81, 0x81, 0x42, 0x3C}
	out := []byte{0x1D, 0x76, 0x30, 0x00, 0x01, 0x00, 0x08, 0x00}
	return append(out, glyph...)
}

// HasBitmapFallback reports whether payload contains a GS v 0 raster.
func HasBitmapFallback(payload []byte) bool {
	for i := 0; i+2 < len(payload); i++ {
		if payload[i] == 0x1D && payload[i+1] == 0x76 && payload[i+2] == 0x30 {
			return true
		}
	}
	return false
}

// TestPage is a short ESC/POS page used by the printer settings dialog.
func TestPage(widthMm int, codePage string) []byte {
	if widthMm != 58 && widthMm != 80 {
		widthMm = 80
	}
	body := Encode(fmt.Sprintf("ERA TEST %dmm əğıöüşç", widthMm), codePage)
	out := []byte{0x1B, '@'}
	out = append(out, body...)
	out = append(out, '\n', 0x1D, 'V', 0x00)
	return out
}
