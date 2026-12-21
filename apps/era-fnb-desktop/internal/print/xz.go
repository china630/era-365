package print

import (
	"fmt"
	"strings"
)

// XSlice is one named total on an X or Z slip.
type XSlice struct {
	Name  string
	Count int
	Total float64
}

// ShiftReport is the printable X or Z body. Totals come from the server.
type ShiftReport struct {
	Kind         string
	ShiftID      string
	SalesTotal   float64
	CheckCount   int
	Tenders      []XSlice
	Waiters      []XSlice
	Halls        []XSlice
	RoomCharge   []XSlice
	RefundTotal  float64
	VoidTotal    float64
	FiscalNote   string
	HotelNote    string
	ExpectedCash float64
	CountedCash  float64
	Variance     float64
}

// DayCloseSheet is the gün sonu cash sheet with signature lines.
type DayCloseSheet struct {
	BusinessDate     string
	CashierName      string
	CashAzn          float64
	CardAzn          float64
	RoomAzn          float64
	IkramAzn         float64
	CariAzn          float64
	RefundAzn        float64
	ShiftOpenWitness string
	CountWitness     string
	ChiefCashierName string
	AccountantName   string
	HotelNote        string
}

func reportBody(rep ShiftReport, widthMm int, reprint bool) string {
	if widthMm != 58 && widthMm != 80 {
		widthMm = 80
	}
	width := cols(widthMm)
	var b strings.Builder
	if reprint {
		b.WriteString("TƏKRAR\n")
	}
	title := "X HESABAT"
	if strings.EqualFold(rep.Kind, "Z") {
		title = "Z HESABAT"
	}
	b.WriteString(title + "\n")
	if rep.ShiftID != "" {
		b.WriteString("Növbə " + rep.ShiftID + "\n")
	}
	b.WriteString(strings.Repeat("-", width) + "\n")
	b.WriteString(pad(width, "CƏM", fmt.Sprintf("%.2f", rep.SalesTotal)) + "\n")
	b.WriteString(pad(width, "ÇEK", fmt.Sprintf("%d", rep.CheckCount)) + "\n")
	writeSlices(&b, width, "ÖDƏNİŞ", rep.Tenders)
	writeSlices(&b, width, "OFİSİANT", rep.Waiters)
	writeSlices(&b, width, "ZAL", rep.Halls)
	writeSlices(&b, width, "OTAQ", rep.RoomCharge)
	b.WriteString(pad(width, "QAYTARMA", fmt.Sprintf("%.2f", rep.RefundTotal)) + "\n")
	b.WriteString(pad(width, "LƏĞV", fmt.Sprintf("%.2f", rep.VoidTotal)) + "\n")
	if strings.EqualFold(rep.Kind, "Z") {
		b.WriteString(pad(width, "GÖZLƏNİLƏN", fmt.Sprintf("%.2f", rep.ExpectedCash)) + "\n")
		b.WriteString(pad(width, "SAYILAN", fmt.Sprintf("%.2f", rep.CountedCash)) + "\n")
		b.WriteString(pad(width, "FƏRQ", fmt.Sprintf("%.2f", rep.Variance)) + "\n")
	}
	if rep.FiscalNote != "" {
		b.WriteString(rep.FiscalNote + "\n")
	}
	if rep.HotelNote != "" {
		b.WriteString(rep.HotelNote + "\n")
	}
	return b.String()
}

func writeSlices(b *strings.Builder, width int, title string, rows []XSlice) {
	if len(rows) == 0 {
		return
	}
	b.WriteString(title + "\n")
	for _, row := range rows {
		b.WriteString(pad(width, row.Name, fmt.Sprintf("%.2f", row.Total)) + "\n")
	}
}

// XReport renders an operational X slip.
func XReport(rep ShiftReport, widthMm int, codePage string, reprint bool) []byte {
	rep.Kind = "X"
	return encodeDoc(reportBody(rep, widthMm, reprint), codePage)
}

// ZReport renders a shift-close Z slip.
func ZReport(rep ShiftReport, widthMm int, codePage string, reprint bool) []byte {
	rep.Kind = "Z"
	return encodeDoc(reportBody(rep, widthMm, reprint), codePage)
}

// DayClose renders the gün sonu cash sheet with witness and signature lines.
func DayClose(sheet DayCloseSheet, widthMm int, codePage string, reprint bool) []byte {
	if widthMm != 58 && widthMm != 80 {
		widthMm = 80
	}
	width := cols(widthMm)
	var b strings.Builder
	if reprint {
		b.WriteString("TƏKRAR\n")
	}
	b.WriteString("GÜN SONU\n")
	b.WriteString(pad(width, "TARİX", sheet.BusinessDate) + "\n")
	b.WriteString(pad(width, "AD SOYAD", sheet.CashierName) + "\n")
	b.WriteString(strings.Repeat("-", width) + "\n")
	b.WriteString(pad(width, "NAĞD", fmt.Sprintf("%.2f", sheet.CashAzn)) + "\n")
	b.WriteString(pad(width, "İKRAM", fmt.Sprintf("%.2f", sheet.IkramAzn)) + "\n")
	b.WriteString(pad(width, "CARİ", fmt.Sprintf("%.2f", sheet.CariAzn)) + "\n")
	b.WriteString(pad(width, "KART", fmt.Sprintf("%.2f", sheet.CardAzn)) + "\n")
	b.WriteString(pad(width, "ODA", fmt.Sprintf("%.2f", sheet.RoomAzn)) + "\n")
	b.WriteString(pad(width, "QAYTARMA", fmt.Sprintf("%.2f", sheet.RefundAzn)) + "\n")
	if sheet.HotelNote != "" {
		b.WriteString(sheet.HotelNote + "\n")
	}
	b.WriteString(strings.Repeat("-", width) + "\n")
	b.WriteString("Kassa açılış şahidi: " + blank(sheet.ShiftOpenWitness) + "\n")
	b.WriteString("Sayım şahidi: " + blank(sheet.CountWitness) + "\n")
	b.WriteString("Baş xəzinədar: " + blank(sheet.ChiefCashierName) + "\n")
	b.WriteString("Mühasib: " + blank(sheet.AccountantName) + "\n")
	b.WriteString("İmza: ______________\n")
	return encodeDoc(b.String(), codePage)
}

func blank(v string) string {
	if strings.TrimSpace(v) == "" {
		return "______________"
	}
	return v
}
