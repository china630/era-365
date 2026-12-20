// Package print renders F&B adisyon and precheck ESC/POS documents.
package print

import (
	"fmt"
	"strings"

	shell "era/desktop-shell/print"
	"era/fnb-desktop/internal/pos"
)

func cols(widthMm int) int {
	if widthMm == 58 {
		return 32
	}
	return 48
}

func pad(width int, left, right string) string {
	space := width - len([]rune(left)) - len([]rune(right))
	if space < 1 {
		space = 1
	}
	return left + strings.Repeat(" ", space) + right
}

// Adisyon renders a precheck. reprint adds the TƏKRAR banner.
func Adisyon(ticket pos.Ticket, widthMm int, codePage string, reprint bool) []byte {
	if widthMm != 58 && widthMm != 80 {
		widthMm = 80
	}
	width := cols(widthMm)
	var b strings.Builder
	if reprint {
		b.WriteString("TƏKRAR\n")
	}
	title := "ÖN ÇEK"
	if ticket.TableCode != "" {
		title += " " + ticket.TableCode
	} else {
		title += " SÜRƏTLİ"
	}
	b.WriteString(title + "\n")
	b.WriteString(fmt.Sprintf("Qonaq: %d  %s\n", ticket.Guests, ticket.Waiter))
	b.WriteString(strings.Repeat("-", width) + "\n")
	for _, line := range ticket.Lines {
		if line.KitchenStatus == "VOID" {
			continue
		}
		b.WriteString(pad(width, fmt.Sprintf("%d %s", line.Qty, line.Description), fmt.Sprintf("%.2f", float64(line.Qty)*line.UnitPriceAzn)) + "\n")
		for _, mod := range line.Modifiers {
			b.WriteString("  + " + mod.Name + "\n")
		}
		if line.Notes != "" {
			b.WriteString("  " + line.Notes + "\n")
		}
	}
	b.WriteString(strings.Repeat("-", width) + "\n")
	b.WriteString(pad(width, "CƏM", fmt.Sprintf("%.2f", ticket.TotalAzn)) + "\n")
	b.WriteString("əğıöüşç\n")
	out := []byte{0x1B, '@'}
	out = append(out, shell.Encode(b.String(), codePage)...)
	out = append(out, '\n', 0x1D, 'V', 0x00)
	return out
}
