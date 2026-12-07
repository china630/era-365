package codemap

import (
	"fmt"
	"strconv"
	"strings"

	"era/lab-connector/internal/core/labmap"
)

// Entry matches LisCodeMap / device config codeMap rows.
type Entry struct {
	DeviceCode  string   `json:"deviceCode"`
	DeviceName  string   `json:"deviceName,omitempty"`
	DeviceUnit  string   `json:"deviceUnit,omitempty"`
	AnalyteCode string   `json:"analyteCode"`
	ServiceCode string   `json:"serviceCode,omitempty"`
	UnitFactor  *float64 `json:"unitFactor,omitempty"`
	UnitOffset  *float64 `json:"unitOffset,omitempty"`
	ManualOnly  bool     `json:"manualOnly,omitempty"`
	Orderable   bool     `json:"orderable,omitempty"`
	NeedsReview bool     `json:"needsReview,omitempty"`
	Ignored     bool     `json:"ignored,omitempty"`
}

// Table resolves device codes/names to ERA analyte/service codes and unit transforms.
// Rows come from the server config cache; there are no built-in analyte rules.
type Table struct {
	device string
	byDev  map[string]Entry
	byName map[string]Entry
	mapper *labmap.Mapper
}

func NewTable(device string, rows []Entry, mapper *labmap.Mapper) *Table {
	t := &Table{
		device: strings.ToLower(strings.TrimSpace(device)),
		byDev:  map[string]Entry{},
		byName: map[string]Entry{},
		mapper: mapper,
	}
	for _, e := range rows {
		t.index(e)
	}
	return t
}

func (t *Table) index(e Entry) {
	if dc := strings.ToUpper(strings.TrimSpace(e.DeviceCode)); dc != "" {
		t.byDev[dc] = e
		t.byName[labmap.NormalizeName(e.DeviceCode)] = e
	}
	if n := labmap.NormalizeName(e.DeviceName); n != "" {
		t.byName[n] = e
	}
}

// Lookup finds a server (or test) row by device code or human test name.
func (t *Table) Lookup(code, name string) (Entry, bool) {
	if t == nil {
		return Entry{}, false
	}
	if e, ok := t.byDev[strings.ToUpper(strings.TrimSpace(code))]; ok {
		return e, true
	}
	if e, ok := t.byName[labmap.NormalizeName(code)]; ok {
		return e, true
	}
	if e, ok := t.byName[labmap.NormalizeName(name)]; ok {
		return e, true
	}
	return Entry{}, false
}

// Resolve maps a device test code to ERA analyte + service codes.
func (t *Table) Resolve(deviceCode string) (analyte, service string, ok bool) {
	e, hit := t.Lookup(deviceCode, deviceCode)
	if hit && !e.Ignored && e.AnalyteCode != "" && !strings.EqualFold(e.AnalyteCode, "IGNORE") {
		svc := strings.TrimSpace(e.ServiceCode)
		return strings.TrimSpace(e.AnalyteCode), svc, true
	}
	if t != nil && t.mapper != nil {
		out := t.mapper.Map(t.device, deviceCode, deviceCode)
		if !out.Unknown && !out.Ignored && out.ERA != "" {
			return out.ERA, "", true
		}
	}
	return "", "", false
}

// UnitTransform applies unitFactor/unitOffset from the server row.
func (t *Table) UnitTransform(deviceCode, analyteCode, rawValue string) (value string, manualOnly bool) {
	e, ok := t.Lookup(deviceCode, deviceCode)
	if !ok {
		return rawValue, false
	}
	if e.ManualOnly {
		return rawValue, true
	}
	factor := 1.0
	offset := 0.0
	if e.UnitFactor != nil {
		factor = *e.UnitFactor
	}
	if e.UnitOffset != nil {
		offset = *e.UnitOffset
	}
	if factor == 1 && offset == 0 {
		return rawValue, false
	}
	n, okN := parseFloat(rawValue)
	if !okN {
		return rawValue, false
	}
	return formatFloat(n*factor + offset), false
}

func (t *Table) ManualOnly(deviceCode string) bool {
	e, ok := t.Lookup(deviceCode, deviceCode)
	return ok && e.ManualOnly
}

// MatchKeys returns upper-case tokens used to intersect with order item codes.
func (t *Table) MatchKeys(deviceCodes []string) map[string]struct{} {
	keys := make(map[string]struct{})
	for _, dc := range deviceCodes {
		dc = strings.TrimSpace(dc)
		if dc == "" {
			continue
		}
		if analyte, service, ok := t.Resolve(dc); ok {
			if analyte != "" {
				keys[strings.ToUpper(analyte)] = struct{}{}
			}
			if service != "" {
				keys[strings.ToUpper(service)] = struct{}{}
			}
		}
		keys[strings.ToUpper(dc)] = struct{}{}
	}
	return keys
}

func parseFloat(v string) (float64, bool) {
	s := strings.TrimSpace(strings.ReplaceAll(v, ",", "."))
	if s == "" || s == "—" || s == ">>>" {
		return 0, false
	}
	n, err := strconv.ParseFloat(s, 64)
	return n, err == nil
}

func formatFloat(n float64) string {
	s := fmt.Sprintf("%.4f", n)
	s = strings.TrimRight(s, "0")
	s = strings.TrimRight(s, ".")
	if s == "" {
		return "0"
	}
	return s
}
