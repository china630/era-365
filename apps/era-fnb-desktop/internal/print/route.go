package print

import "strings"

// Route is one kitchen routing rule from policy.
type Route struct {
	DocumentType string `json:"documentType"`
	Station      string `json:"station"`
	CategoryID   string `json:"categoryId"`
	PrinterID    string `json:"printerId"`
	Copies       int    `json:"copies"`
	HallID       string `json:"hallId"`
	DeviceID     string `json:"deviceId"`
}

// Target is one printer plus copy count after overrides.
type Target struct {
	PrinterID string
	Copies    int
}

// Resolve picks printers for one fired line.
// Device override beats hall override, which beats the station/category rule.
// An unmatched line goes to defaultPrinterID. An empty default returns no target
// so the caller can queue the error instead of dropping the ticket.
func Resolve(routes []Route, documentType, station, categoryID, hallID, deviceID, defaultPrinterID string) []Target {
	best := 0
	var picked []Route
	for _, route := range routes {
		if route.DocumentType != "" && !strings.EqualFold(route.DocumentType, documentType) {
			continue
		}
		if route.Station != "" && !strings.EqualFold(route.Station, station) {
			continue
		}
		if route.CategoryID != "" && route.CategoryID != categoryID {
			continue
		}
		if route.HallID != "" && route.HallID != hallID {
			continue
		}
		if route.DeviceID != "" && route.DeviceID != deviceID {
			continue
		}
		score := 1
		if route.Station != "" {
			score += 2
		}
		if route.CategoryID != "" {
			score += 2
		}
		if route.HallID != "" {
			score += 4
		}
		if route.DeviceID != "" {
			score += 8
		}
		if score > best {
			best = score
			picked = []Route{route}
			continue
		}
		if score == best && score > 0 {
			picked = append(picked, route)
		}
	}
	if len(picked) == 0 {
		if defaultPrinterID == "" {
			return nil
		}
		return []Target{{PrinterID: defaultPrinterID, Copies: 1}}
	}
	out := make([]Target, 0, len(picked))
	seen := map[string]int{}
	for _, route := range picked {
		copies := route.Copies
		if copies < 1 {
			copies = 1
		}
		if i, ok := seen[route.PrinterID]; ok {
			if copies > out[i].Copies {
				out[i].Copies = copies
			}
			continue
		}
		seen[route.PrinterID] = len(out)
		out = append(out, Target{PrinterID: route.PrinterID, Copies: copies})
	}
	return out
}

// DocumentTypeForStation returns BAR_TICKET for the bar station.
func DocumentTypeForStation(station string) string {
	if strings.EqualFold(station, "BAR") {
		return "BAR_TICKET"
	}
	return "KITCHEN_TICKET"
}
