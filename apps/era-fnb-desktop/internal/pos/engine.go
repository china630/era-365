// Package pos is the local hall and ticket engine. The server stays the source of truth;
// this package applies mutations immediately and queues them for the outbox.
package pos

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"era/fnb-desktop/internal/totals"
)

// Hall is one floor area from the catalog.
type Hall struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// Table is one seat group. Status is a UI status, not only the server enum.
type Table struct {
	ID          string `json:"id"`
	HallID      string `json:"hallId"`
	Code        string `json:"code"`
	Name        string `json:"name"`
	Seats       int    `json:"seats"`
	PosX        int    `json:"posX"`
	PosY        int    `json:"posY"`
	Status      string `json:"status"`
	TicketID    string `json:"ticketId"`
	Guests      int    `json:"guests"`
	Waiter      string `json:"waiter"`
	OpenedAt    string `json:"openedAt"`
	OfflineLock bool   `json:"offlineLock"`
}

// Modifier is one chosen add-on.
type Modifier struct {
	ModifierID    string  `json:"modifierId"`
	Name          string  `json:"name"`
	PriceDeltaAzn float64 `json:"priceDeltaAzn"`
	Qty           int     `json:"qty"`
}

// Line is one check row.
type Line struct {
	ID            string     `json:"id"`
	Description   string     `json:"description"`
	Qty           int        `json:"qty"`
	UnitPriceAzn  float64    `json:"unitPriceAzn"`
	Notes         string     `json:"notes"`
	SeatNo        int        `json:"seatNo"`
	CourseNumber  int        `json:"courseNumber"`
	KitchenStatus string     `json:"kitchenStatus"`
	LineOp        string     `json:"lineOp"`
	MenuItemPlu   string     `json:"menuItemPlu"`
	Station       string     `json:"station"`
	CategoryID    string     `json:"categoryId"`
	FiredAt       string     `json:"firedAt"`
	Served        bool       `json:"served"`
	Modifiers     []Modifier `json:"modifiers"`
}

// Payment is one local tender. Card numbers are never stored.
type Payment struct {
	ID           string  `json:"id"`
	Method       string  `json:"method"`
	AmountAzn    float64 `json:"amountAzn"`
	CashTendered float64 `json:"cashTendered"`
	RRN          string  `json:"rrn,omitempty"`
	AuthCode     string  `json:"authCode,omitempty"`
	Status       string  `json:"status"`
}

// Ticket is one open check.
type Ticket struct {
	ID              string    `json:"id"`
	TableID         string    `json:"tableId"`
	TableCode       string    `json:"tableCode"`
	HallID          string    `json:"hallId"`
	Status          string    `json:"status"`
	Waiter          string    `json:"waiter"`
	Guests          int       `json:"guests"`
	GuestName       string    `json:"guestName"`
	OpenedAt        string    `json:"openedAt"`
	DiscountPercent float64   `json:"discountPercent"`
	SubtotalAzn     float64   `json:"subtotalAzn"`
	TotalAzn        float64   `json:"totalAzn"`
	Precheck        bool      `json:"precheck"`
	AwaitingPay     bool      `json:"awaitingPay"`
	Quick           bool      `json:"quick"`
	FiscalRoute     string    `json:"fiscalRoute"`
	FiscalStatus    string    `json:"fiscalStatus"`
	HotelPending    bool      `json:"hotelPending"`
	ChangeAzn       float64   `json:"changeAzn"`
	RoomNumber      string    `json:"roomNumber"`
	ReservationID   string    `json:"reservationId"`
	Payments        []Payment `json:"payments"`
	Lines           []Line    `json:"lines"`
}

// Conflict is two versions of one table after an offline clash.
type Conflict struct {
	TableID    string `json:"tableId"`
	LocalJSON  string `json:"localJson"`
	RemoteJSON string `json:"remoteJson"`
	ClientOpID string `json:"clientOpId"`
}

// Floor is the cached hall plan and open checks.
type Floor struct {
	Halls     []Hall     `json:"halls"`
	Tables    []Table    `json:"tables"`
	Tickets   []Ticket   `json:"tickets"`
	Conflicts []Conflict `json:"conflicts"`
}

// CatalogItem is one sellable dish.
type CatalogItem struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	Plu        string  `json:"plu"`
	PriceAzn   float64 `json:"priceAzn"`
	Station    string  `json:"station"`
	CategoryID string  `json:"categoryId"`
	Portions   []struct {
		ID       string  `json:"id"`
		Name     string  `json:"name"`
		PriceAzn float64 `json:"priceAzn"`
	} `json:"portions"`
	ModifierGroups []ModifierGroup `json:"modifierGroups"`
}

// ModifierGroup enforces min/max selection.
type ModifierGroup struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	MinSelect int    `json:"minSelect"`
	MaxSelect int    `json:"maxSelect"`
	Required  bool   `json:"required"`
	Modifiers []struct {
		ID            string  `json:"id"`
		Name          string  `json:"name"`
		PriceDeltaAzn float64 `json:"priceDeltaAzn"`
	} `json:"modifiers"`
}

// Catalog is the cached menu and floor plan.
type Catalog struct {
	Halls  []Hall `json:"halls"`
	Tables []struct {
		ID     string `json:"id"`
		HallID string `json:"hallId"`
		Code   string `json:"code"`
		Name   string `json:"name"`
		Seats  int    `json:"seats"`
		PosX   int    `json:"posX"`
		PosY   int    `json:"posY"`
		Status string `json:"status"`
	} `json:"tables"`
	Categories []struct {
		ID    string        `json:"id"`
		Name  string        `json:"name"`
		Items []CatalogItem `json:"items"`
	} `json:"categories"`
}

// Op is one queued mutation.
type Op struct {
	ClientOpID string
	Kind       string
	Payload    map[string]any
}

func (f *Floor) ticket(id string) *Ticket {
	for i := range f.Tickets {
		if f.Tickets[i].ID == id {
			return &f.Tickets[i]
		}
	}
	return nil
}

func (f *Floor) table(id string) *Table {
	for i := range f.Tables {
		if f.Tables[i].ID == id {
			return &f.Tables[i]
		}
	}
	return nil
}

func recalc(t *Ticket) {
	lines := make([]totals.Line, 0, len(t.Lines))
	for _, line := range t.Lines {
		lines = append(lines, totals.Line{Qty: line.Qty, UnitPriceAzn: line.UnitPriceAzn, KitchenStatus: line.KitchenStatus, LineOp: line.LineOp})
	}
	got := totals.Compute(lines, t.DiscountPercent)
	t.SubtotalAzn = got.SubtotalAzn
	t.TotalAzn = got.TotalAzn
}

func paint(f *Floor) {
	for i := range f.Tables {
		table := &f.Tables[i]
		table.Status = "FREE"
		table.TicketID = ""
		table.Guests = 0
		table.Waiter = ""
		table.OpenedAt = ""
		if table.OfflineLock {
			table.Status = "OFFLINE_BLOCK"
		}
	}
	for _, ticket := range f.Tickets {
		if ticket.TableID == "" || ticket.Status != "OPEN" {
			continue
		}
		table := f.table(ticket.TableID)
		if table == nil {
			continue
		}
		table.TicketID = ticket.ID
		table.Guests = ticket.Guests
		table.Waiter = ticket.Waiter
		table.OpenedAt = ticket.OpenedAt
		switch {
		case ticket.AwaitingPay:
			table.Status = "AWAITING_PAY"
		case ticket.Precheck:
			table.Status = "PRECHECK"
		default:
			table.Status = "OCCUPIED"
		}
		if table.OfflineLock {
			table.Status = "OFFLINE_BLOCK"
		}
	}
}

// LoadCatalog seeds empty tables from the catalog snapshot.
func LoadCatalog(raw string) (Catalog, Floor, error) {
	var cat Catalog
	if err := json.Unmarshal([]byte(raw), &cat); err != nil {
		return Catalog{}, Floor{}, err
	}
	for i := range cat.Categories {
		for j := range cat.Categories[i].Items {
			cat.Categories[i].Items[j].CategoryID = cat.Categories[i].ID
			if cat.Categories[i].Items[j].Station == "" {
				cat.Categories[i].Items[j].Station = "MAIN"
			}
		}
	}
	floor := Floor{Halls: cat.Halls}
	for _, table := range cat.Tables {
		floor.Tables = append(floor.Tables, Table{
			ID: table.ID, HallID: table.HallID, Code: table.Code, Name: table.Name,
			Seats: table.Seats, PosX: table.PosX, PosY: table.PosY, Status: "FREE",
		})
	}
	return cat, floor, nil
}

// ValidateModifiers rejects a required group that is short or over the max.
func ValidateModifiers(item CatalogItem, chosen []Modifier) error {
	for _, group := range item.ModifierGroups {
		count := 0
		for _, pick := range chosen {
			for _, mod := range group.Modifiers {
				if mod.ID == pick.ModifierID {
					count++
				}
			}
		}
		min := group.MinSelect
		if group.Required && min < 1 {
			min = 1
		}
		if count < min {
			return fmt.Errorf("modifier_required:%s", group.Name)
		}
		if group.MaxSelect > 0 && count > group.MaxSelect {
			return fmt.Errorf("modifier_max:%s", group.Name)
		}
	}
	return nil
}

// FindItem looks up a dish by PLU.
func FindItem(cat Catalog, plu string) (CatalogItem, bool) {
	for _, category := range cat.Categories {
		for _, item := range category.Items {
			if item.Plu == plu || item.ID == plu {
				return item, true
			}
		}
	}
	return CatalogItem{}, false
}

// OpenTicket opens a table or a quick check.
func OpenTicket(f *Floor, id, tableID, waiter string, guests int, now time.Time, offline bool) (Op, error) {
	if guests < 1 {
		guests = 1
	}
	ticket := Ticket{
		ID: id, TableID: tableID, Status: "OPEN", Waiter: waiter, Guests: guests,
		OpenedAt: now.UTC().Format(time.RFC3339), Quick: tableID == "",
	}
	if tableID != "" {
		table := f.table(tableID)
		if table == nil {
			return Op{}, errors.New("table_not_found")
		}
		if table.TicketID != "" {
			return Op{}, errors.New("table_occupied")
		}
		ticket.TableCode = table.Code
		ticket.HallID = table.HallID
		if offline {
			table.OfflineLock = true
		}
	}
	f.Tickets = append(f.Tickets, ticket)
	paint(f)
	return Op{Kind: "ticket.open", Payload: map[string]any{
		"clientTicketId": id, "tableId": tableID, "covers": guests, "waiterLabel": waiter,
	}}, nil
}

// AddLine appends a dish after modifier validation.
func AddLine(f *Floor, cat Catalog, ticketID, lineID, plu string, qty int, portionPrice *float64, mods []Modifier, notes string, seat, course int) (Op, error) {
	ticket := f.ticket(ticketID)
	if ticket == nil || ticket.Status != "OPEN" {
		return Op{}, errors.New("ticket_not_open")
	}
	item, ok := FindItem(cat, plu)
	if !ok {
		return Op{}, errors.New("item_not_found")
	}
	if err := ValidateModifiers(item, mods); err != nil {
		return Op{}, err
	}
	if qty < 1 {
		qty = 1
	}
	if course < 0 {
		course = 0
	}
	unit := item.PriceAzn
	if portionPrice != nil {
		unit = *portionPrice
	}
	desc := item.Name
	for _, mod := range mods {
		deltaQty := mod.Qty
		if deltaQty < 1 {
			deltaQty = 1
		}
		unit += mod.PriceDeltaAzn * float64(deltaQty)
	}
	unit = float64(int(unit*100+0.5)) / 100
	ticket.Lines = append(ticket.Lines, Line{
		ID: lineID, Description: desc, Qty: qty, UnitPriceAzn: unit, Notes: notes,
		SeatNo: seat, CourseNumber: course, KitchenStatus: "NEW", LineOp: "NONE",
		MenuItemPlu: item.Plu, Station: item.Station, CategoryID: item.CategoryID, Modifiers: mods,
	})
	recalc(ticket)
	paint(f)
	return Op{Kind: "ticket.addLine", Payload: map[string]any{
		"clientTicketId": ticketID, "clientLineId": lineID, "description": desc, "qty": qty,
		"unitPriceAzn": item.PriceAzn, "menuItemPlu": item.Plu, "notes": notes, "seatNo": seat,
		"courseNumber": course, "modifiers": mods,
	}}, nil
}

// FireAllUnsent marks every NEW line fired, including course 0 hold lines (staff-switch flow).
func FireAllUnsent(f *Floor, ticketID string) (Op, error) {
	ticket := f.ticket(ticketID)
	if ticket == nil {
		return Op{}, errors.New("ticket_not_open")
	}
	n := 0
	for i := range ticket.Lines {
		line := &ticket.Lines[i]
		if line.KitchenStatus != "NEW" {
			continue
		}
		line.KitchenStatus = "FIRED"
		if line.FiredAt == "" {
			line.FiredAt = time.Now().UTC().Format(time.RFC3339)
		}
		n++
	}
	if n == 0 {
		return Op{}, errors.New("nothing_to_fire")
	}
	paint(f)
	return Op{Kind: "ticket.fire", Payload: map[string]any{"clientTicketId": ticketID}}, nil
}

// Fire sends NEW lines of one course. Course 0 is "sonra göndər" and stays NEW.
func Fire(f *Floor, ticketID string, course int) (Op, error) {
	ticket := f.ticket(ticketID)
	if ticket == nil {
		return Op{}, errors.New("ticket_not_open")
	}
	n := 0
	for i := range ticket.Lines {
		line := &ticket.Lines[i]
		if line.KitchenStatus != "NEW" {
			continue
		}
		if course > 0 && line.CourseNumber != course {
			continue
		}
		if course == 0 && line.CourseNumber == 0 {
			continue
		}
		line.KitchenStatus = "FIRED"
		if line.FiredAt == "" {
			line.FiredAt = time.Now().UTC().Format(time.RFC3339)
		}
		n++
	}
	if n == 0 {
		return Op{}, errors.New("nothing_to_fire")
	}
	kind := "ticket.fire"
	payload := map[string]any{"clientTicketId": ticketID}
	if course > 0 {
		kind = "ticket.fireCourse"
		payload["courseNumber"] = course
	}
	return Op{Kind: kind, Payload: payload}, nil
}

// VoidLine removes a line. After fire, reason and void right are required.
func VoidLine(f *Floor, ticketID, lineID, reason string, canVoid bool) (Op, error) {
	ticket := f.ticket(ticketID)
	if ticket == nil {
		return Op{}, errors.New("ticket_not_open")
	}
	for i := range ticket.Lines {
		line := &ticket.Lines[i]
		if line.ID != lineID {
			continue
		}
		if line.KitchenStatus != "NEW" {
			if strings.TrimSpace(reason) == "" {
				return Op{}, errors.New("void_reason_required")
			}
			if !canVoid {
				return Op{}, errors.New("void_forbidden")
			}
		}
		line.KitchenStatus = "VOID"
		recalc(ticket)
		return Op{Kind: "ticket.voidLine", Payload: map[string]any{
			"clientTicketId": ticketID, "clientLineId": lineID, "reason": reason,
		}}, nil
	}
	return Op{}, errors.New("line_not_found")
}

// Discount sets a percent when the staff has the discount right.
func Discount(f *Floor, ticketID string, percent float64, canDiscount bool) (Op, error) {
	if !canDiscount {
		return Op{}, errors.New("discount_forbidden")
	}
	ticket := f.ticket(ticketID)
	if ticket == nil {
		return Op{}, errors.New("ticket_not_open")
	}
	ticket.DiscountPercent = percent
	recalc(ticket)
	return Op{Kind: "ticket.discount", Payload: map[string]any{"clientTicketId": ticketID, "discountPercent": percent}}, nil
}

// Move relocates a check. Requires the move right.
func Move(f *Floor, ticketID, tableID string, canMove bool) (Op, error) {
	if !canMove {
		return Op{}, errors.New("move_forbidden")
	}
	ticket := f.ticket(ticketID)
	table := f.table(tableID)
	if ticket == nil || table == nil {
		return Op{}, errors.New("table_not_found")
	}
	if table.TicketID != "" && table.TicketID != ticketID {
		return Op{}, errors.New("table_occupied")
	}
	ticket.TableID = tableID
	ticket.TableCode = table.Code
	ticket.HallID = table.HallID
	ticket.Quick = false
	paint(f)
	return Op{Kind: "ticket.move", Payload: map[string]any{"clientTicketId": ticketID, "tableId": tableID}}, nil
}

// Merge moves source lines into the target check.
func Merge(f *Floor, targetID, sourceID string, canMove bool) (Op, error) {
	if !canMove {
		return Op{}, errors.New("move_forbidden")
	}
	target := f.ticket(targetID)
	source := f.ticket(sourceID)
	if target == nil || source == nil {
		return Op{}, errors.New("ticket_not_open")
	}
	target.Lines = append(target.Lines, source.Lines...)
	source.Status = "CLOSED"
	source.Lines = nil
	recalc(target)
	paint(f)
	return Op{Kind: "ticket.merge", Payload: map[string]any{"clientTicketId": targetID, "sourceClientTicketId": sourceID}}, nil
}

// MarkPrecheck flags the table as precheck / awaiting pay.
func MarkPrecheck(f *Floor, ticketID string) (Op, error) {
	ticket := f.ticket(ticketID)
	if ticket == nil {
		return Op{}, errors.New("ticket_not_open")
	}
	ticket.Precheck = true
	ticket.AwaitingPay = true
	paint(f)
	return Op{Kind: "ticket.precheck", Payload: map[string]any{"clientTicketId": ticketID}}, nil
}

// RecordConflict stores both versions for the manager dialog.
func RecordConflict(f *Floor, tableID, local, remote, opID string) {
	f.Conflicts = append(f.Conflicts, Conflict{TableID: tableID, LocalJSON: local, RemoteJSON: remote, ClientOpID: opID})
}
