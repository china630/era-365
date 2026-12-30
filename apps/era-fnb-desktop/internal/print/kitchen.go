package print

import (
	"fmt"
	"strings"

	shell "era/desktop-shell/print"
	"era/fnb-desktop/internal/pos"
)

// KitchenTicket is one station runner. Guest data is limited to table, waiter, and covers.
type KitchenTicket struct {
	TableCode string
	Waiter    string
	Guests    int
	Station   string
	Course    int
	Void      bool
	Reprint   bool
	Copy      bool
	Lines     []pos.Line
}

// RenderKitchen builds an ESC/POS kitchen or bar ticket. widthMm is 58 or 80.
func RenderKitchen(doc KitchenTicket, widthMm int, codePage string) []byte {
	if widthMm != 58 && widthMm != 80 {
		widthMm = 80
	}
	width := cols(widthMm)
	var b strings.Builder
	if doc.Copy {
		b.WriteString("KOPYA\n")
	}
	if doc.Reprint {
		b.WriteString("TƏKRAR\n")
	}
	if doc.Void {
		b.WriteString("LƏĞV\n")
	}
	title := "MƏTBƏX"
	if strings.EqualFold(doc.Station, "BAR") {
		title = "BAR"
	}
	if doc.Station != "" {
		title += " " + doc.Station
	}
	b.WriteString(title + "\n")
	if doc.TableCode != "" {
		b.WriteString("Masa " + doc.TableCode + "\n")
	} else {
		b.WriteString("SÜRƏTLİ\n")
	}
	b.WriteString(fmt.Sprintf("Qonaq: %d  %s\n", doc.Guests, doc.Waiter))
	if doc.Course > 0 {
		b.WriteString(fmt.Sprintf("Kurs %d\n", doc.Course))
	}
	b.WriteString(strings.Repeat("-", width) + "\n")
	for _, line := range doc.Lines {
		b.WriteString(fmt.Sprintf("%d %s\n", line.Qty, line.Description))
		for _, mod := range line.Modifiers {
			b.WriteString("  + " + mod.Name + "\n")
		}
		if line.Notes != "" {
			b.WriteString("  " + line.Notes + "\n")
		}
		if line.SeatNo > 0 {
			b.WriteString(fmt.Sprintf("  Qonaq %d\n", line.SeatNo))
		}
	}
	b.WriteString(strings.Repeat("-", width) + "\n")
	out := []byte{0x1B, '@'}
	out = append(out, shell.Encode(b.String(), codePage)...)
	out = append(out, '\n', 0x1D, 'V', 0x00)
	return out
}
