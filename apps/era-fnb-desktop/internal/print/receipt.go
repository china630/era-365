package print

import (
	"fmt"
	"strings"

	shell "era/desktop-shell/print"
	"era/fnb-desktop/internal/pay"
	"era/fnb-desktop/internal/pos"
)

// DrawerKick is the ESC/POS pulse. pin 0 or 1 selects the drawer connector.
func DrawerKick(pin int) []byte {
	if pin != 1 {
		pin = 0
	}
	return []byte{0x1B, 0x70, byte(pin), 0x19, 0xFA}
}

func receiptBody(title string, ticket pos.Ticket, lines []pay.Line, widthMm int, reprint bool) string {
	if widthMm != 58 && widthMm != 80 {
		widthMm = 80
	}
	width := cols(widthMm)
	var b strings.Builder
	if reprint {
		b.WriteString("TƏKRAR\n")
	}
	b.WriteString(title + "\n")
	if ticket.TableCode != "" {
		b.WriteString("Masa " + ticket.TableCode + "\n")
	}
	b.WriteString(strings.Repeat("-", width) + "\n")
	b.WriteString(pad(width, "CƏM", fmt.Sprintf("%.2f", ticket.TotalAzn)) + "\n")
	for _, line := range lines {
		b.WriteString(pad(width, line.Method, fmt.Sprintf("%.2f", line.Amount)) + "\n")
	}
	change := pay.Change(lines)
	if change > 0 {
		b.WriteString(pad(width, "QALIQPUL", fmt.Sprintf("%.2f", change)) + "\n")
	}
	b.WriteString("Qeyri-fiskal qəbz\n")
	return b.String()
}

func encodeDoc(text, codePage string) []byte {
	out := []byte{0x1B, '@'}
	out = append(out, shell.Encode(text, codePage)...)
	out = append(out, '\n', 0x1D, 'V', 0x00)
	return out
}

// PaymentReceipt is a local tender slip. The fiscal receipt is printed by the cash register.
func PaymentReceipt(ticket pos.Ticket, lines []pay.Line, widthMm int, codePage string, reprint bool) []byte {
	return encodeDoc(receiptBody("ÖDƏNİŞ QƏBZİ", ticket, lines, widthMm, reprint), codePage)
}

// RefundSlip is the local refund document.
func RefundSlip(ticket pos.Ticket, method string, amount float64, widthMm int, codePage string, reprint bool) []byte {
	lines := []pay.Line{{Method: method, Amount: amount}}
	return encodeDoc(receiptBody("QAYTARMA SLİPİ", ticket, lines, widthMm, reprint), codePage)
}

// PaymentReceiptWithDrawer appends a drawer pulse after a cash receipt when the printer has a drawer.
func PaymentReceiptWithDrawer(ticket pos.Ticket, lines []pay.Line, widthMm int, codePage string, drawerPin *int) []byte {
	doc := PaymentReceipt(ticket, lines, widthMm, codePage, false)
	cash := false
	for _, line := range lines {
		if strings.EqualFold(line.Method, "CASH") {
			cash = true
		}
	}
	if cash && drawerPin != nil {
		doc = append(doc, DrawerKick(*drawerPin)...)
	}
	return doc
}
