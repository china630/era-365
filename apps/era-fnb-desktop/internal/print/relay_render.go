package print

import (
	"encoding/json"

	"era/fnb-desktop/internal/pos"
)

// KitchenRenderV1 is the server structured kitchen ticket (desktop ≥0.2).
type KitchenRenderV1 struct {
	TableCode string `json:"tableCode"`
	Waiter    string `json:"waiter"`
	Guests    int    `json:"guests"`
	Station   string `json:"station"`
	Course    int    `json:"course"`
	Void      bool   `json:"void"`
	Reprint   bool   `json:"reprint"`
	Copy      bool   `json:"copy"`
	Copies    int    `json:"copies"`
	WidthMm   int    `json:"widthMm"`
	CodePage  string `json:"codePage"`
	Locale    string `json:"locale"`
	Lines     []struct {
		Qty         int    `json:"qty"`
		Description string `json:"description"`
		Notes       string `json:"notes"`
		SeatNo      int    `json:"seatNo"`
		Modifiers   []struct {
			Name string `json:"name"`
		} `json:"modifiers"`
	} `json:"lines"`
}

// PrecheckRenderV1 is the server structured precheck / adisyon.
type PrecheckRenderV1 struct {
	TableCode string  `json:"tableCode"`
	Waiter    string  `json:"waiter"`
	Guests    int     `json:"guests"`
	Reprint   bool    `json:"reprint"`
	Copy      bool    `json:"copy"`
	Copies    int     `json:"copies"`
	WidthMm   int     `json:"widthMm"`
	CodePage  string  `json:"codePage"`
	TotalAzn  float64 `json:"totalAzn"`
	Lines     []struct {
		Qty       int     `json:"qty"`
		Name      string  `json:"name"`
		AmountAzn float64 `json:"amountAzn"`
		Notes     string  `json:"notes"`
		Modifiers []struct {
			Name string `json:"name"`
		} `json:"modifiers"`
	} `json:"lines"`
}

func decodeStructured[T any](raw any) (T, bool) {
	var zero T
	if raw == nil {
		return zero, false
	}
	b, err := json.Marshal(raw)
	if err != nil {
		return zero, false
	}
	var out T
	if err := json.Unmarshal(b, &out); err != nil {
		return zero, false
	}
	return out, true
}

// RenderRelayPayload prefers kitchenRenderV1 / precheckRenderV1 and falls back to payloadB64.
func RenderRelayPayload(payload map[string]any, widthMm int, codePage string) ([][]byte, bool) {
	if payload == nil {
		return nil, false
	}
	if raw, ok := payload["kitchenRenderV1"]; ok && raw != nil {
		doc, ok := decodeStructured[KitchenRenderV1](raw)
		if !ok {
			return nil, false
		}
		ticket := KitchenTicket{
			TableCode: doc.TableCode,
			Waiter:    doc.Waiter,
			Guests:    doc.Guests,
			Station:   doc.Station,
			Course:    doc.Course,
			Void:      doc.Void,
			Reprint:   doc.Reprint,
			Copy:      doc.Copy,
		}
		for _, line := range doc.Lines {
			row := pos.Line{
				Qty:         line.Qty,
				Description: line.Description,
				Notes:       line.Notes,
				SeatNo:      line.SeatNo,
			}
			for _, mod := range line.Modifiers {
				row.Modifiers = append(row.Modifiers, pos.Modifier{Name: mod.Name})
			}
			ticket.Lines = append(ticket.Lines, row)
		}
		w := doc.WidthMm
		if w == 0 {
			w = widthMm
		}
		page := doc.CodePage
		if page == "" {
			page = codePage
		}
		copies := doc.Copies
		if copies < 1 {
			copies = 1
		}
		out := make([][]byte, 0, copies)
		rendered := RenderKitchen(ticket, w, page)
		for i := 0; i < copies; i++ {
			out = append(out, rendered)
		}
		return out, true
	}
	if raw, ok := payload["precheckRenderV1"]; ok && raw != nil {
		doc, ok := decodeStructured[PrecheckRenderV1](raw)
		if !ok {
			return nil, false
		}
		ticket := pos.Ticket{
			TableCode: doc.TableCode,
			Waiter:    doc.Waiter,
			Guests:    doc.Guests,
			TotalAzn:  doc.TotalAzn,
		}
		for _, line := range doc.Lines {
			row := pos.Line{
				Qty:          line.Qty,
				Description:  line.Name,
				UnitPriceAzn: 0,
				Notes:        line.Notes,
			}
			if line.Qty > 0 {
				row.UnitPriceAzn = line.AmountAzn / float64(line.Qty)
			}
			for _, mod := range line.Modifiers {
				row.Modifiers = append(row.Modifiers, pos.Modifier{Name: mod.Name})
			}
			ticket.Lines = append(ticket.Lines, row)
		}
		w := doc.WidthMm
		if w == 0 {
			w = widthMm
		}
		page := doc.CodePage
		if page == "" {
			page = codePage
		}
		copies := doc.Copies
		if copies < 1 {
			copies = 1
		}
		rendered := Adisyon(ticket, w, page, doc.Reprint || doc.Copy)
		out := make([][]byte, 0, copies)
		for i := 0; i < copies; i++ {
			out = append(out, rendered)
		}
		return out, true
	}
	return nil, false
}
