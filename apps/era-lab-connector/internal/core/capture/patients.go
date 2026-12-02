package capture

import (
	"sort"
	"strings"
	"time"

	"era/lab-connector/internal/core/labcatalog"
	"era/lab-connector/internal/core/patientid"
)

type PatientFilter struct {
	Query        string `json:"query"`
	Status       string `json:"status"`   // all|received|repeat|incomplete
	DateFrom     string `json:"dateFrom"` // YYYY-MM-DD
	DateTo       string `json:"dateTo"`
	Device       string `json:"device"`
	CriticalOnly bool   `json:"criticalOnly"`
	Page         int    `json:"page"`
	PageSize     int    `json:"pageSize"`
	Timezone     string `json:"timezone"`
}

type PanelRow struct {
	PanelCode   string   `json:"panelCode"`
	PanelTitle  string   `json:"panelTitle"`
	Accepted    int      `json:"accepted"`
	Total       int      `json:"total"`
	Status      string   `json:"status"` // received
	Devices     []string `json:"devices"`
	ReceivedAt  string   `json:"receivedAt"`
	HasRepeat   bool     `json:"hasRepeat"`
	Incomplete  bool     `json:"incomplete"`
	HasCritical bool     `json:"hasCritical"`
}

type PatientRow struct {
	PatientID   string     `json:"patientId"`
	DisplayCode string     `json:"displayCode"`
	FullName    string     `json:"fullName"`
	PanelCount  int        `json:"panelCount"`
	LastAt      string     `json:"lastAt"`
	HasCritical bool       `json:"hasCritical"`
	Panels      []PanelRow `json:"panels"`
}

type PatientPage struct {
	Items      []PatientRow `json:"items"`
	Page       int          `json:"page"`
	PageSize   int          `json:"pageSize"`
	Total      int          `json:"total"`
	TotalPages int          `json:"totalPages"`
}

type PanelDetail struct {
	PatientID   string       `json:"patientId"`
	DisplayCode string       `json:"displayCode"`
	FullName    string       `json:"fullName"`
	PanelCode   string       `json:"panelCode"`
	PanelTitle  string       `json:"panelTitle"`
	Lines       []ResultLine `json:"lines"`
	ReceivedAt  string       `json:"receivedAt"`
	Devices     []string     `json:"devices"`
}

type UnmatchedRow struct {
	PacketID   string `json:"packetId"`
	ReceivedAt string `json:"receivedAt"`
	Device     string `json:"device"`
	Reason     string `json:"reason"` // no_id|bad_format|unknown_test
	PatientRaw string `json:"patientRaw"`
	RawName    string `json:"rawName,omitempty"`
	Count      int    `json:"count"`
	Reviewed   bool   `json:"reviewed"`
}

type UnmatchedPage struct {
	Items []UnmatchedRow `json:"items"`
	Total int            `json:"total"`
}

type PatientDirectory interface {
	Lookup(pcode string) (fullName string, ok bool)
}

type StubDirectory struct{}

func (StubDirectory) Lookup(string) (string, bool) { return "", false }

func ListPatients(lines []ResultLine, filter PatientFilter, dir PatientDirectory, lang string) PatientPage {
	if filter.Timezone == "" {
		filter.Timezone = "Asia/Baku"
	}
	if filter.PageSize != 25 && filter.PageSize != 50 && filter.PageSize != 100 {
		filter.PageSize = 25
	}
	if filter.Page < 1 {
		filter.Page = 1
	}
	cat := labcatalog.MustLoad()
	q := strings.TrimSpace(filter.Query)
	qDigits := digitsOnly(q)
	if canon, st := patientid.Normalize(q); st == patientid.OK {
		qDigits = canon
	}

	type gkey struct{ patient, panel, day string }
	type cell struct {
		lines    []ResultLine
		devices  map[string]bool
		critical bool
		repeat   bool
		incompl  bool
		lastAt   string
	}
	groups := map[gkey]*cell{}

	for _, rl := range lines {
		if rl.Ignored || rl.Dup {
			continue
		}
		if rl.IDStatus != "" && rl.IDStatus != "ok" {
			continue
		}
		if rl.PatientID == "" || rl.UnknownTest || rl.ERACode == "" || rl.PanelCode == "" {
			continue
		}
		if filter.Device != "" && !strings.EqualFold(filter.Device, rl.Device) && !deviceAliasMatch(filter.Device, rl.Device) {
			continue
		}
		day := dayInTZ(rl.ReceivedAt, filter.Timezone)
		if filter.DateFrom != "" && day < filter.DateFrom {
			continue
		}
		if filter.DateTo != "" && day > filter.DateTo {
			continue
		}
		k := gkey{rl.PatientID, rl.PanelCode, day}
		c := groups[k]
		if c == nil {
			c = &cell{devices: map[string]bool{}}
			groups[k] = c
		}
		c.devices[rl.Device] = true
		c.lines = append(c.lines, rl)
		if rl.PacketIncomplete {
			c.incompl = true
		}
		if rl.Flag == "CRITICAL" {
			c.critical = true
		}
		if c.lastAt == "" || rl.ReceivedAt > c.lastAt {
			c.lastAt = rl.ReceivedAt
		}
	}
	for _, c := range groups {
		seen := map[string]int{}
		for _, rl := range c.lines {
			seen[rl.ERACode]++
			if seen[rl.ERACode] > 1 {
				c.repeat = true
			}
		}
	}

	type pann struct {
		row PanelRow
		day string
	}
	byPatient := map[string][]pann{}
	for k, c := range groups {
		pan, _ := cat.PanelByCode(k.panel)
		acc := uniqueERA(c.lines)
		pr := PanelRow{
			PanelCode:   k.panel,
			PanelTitle:  labcatalog.FormatNameAndCode(pan.Title.Get(lang), k.panel),
			Accepted:    acc,
			Total:       len(pan.Tests),
			Status:      "received",
			Devices:     keys(c.devices),
			ReceivedAt:  c.lastAt,
			HasRepeat:   c.repeat,
			Incomplete:  c.incompl || (len(pan.Tests) > 0 && acc < len(pan.Tests)),
			HasCritical: c.critical,
		}
		byPatient[k.patient] = append(byPatient[k.patient], pann{pr, k.day})
	}

	var patients []PatientRow
	for pid, pans := range byPatient {
		sort.Slice(pans, func(i, j int) bool { return pans[i].row.ReceivedAt > pans[j].row.ReceivedAt })
		row := PatientRow{
			PatientID: pid, DisplayCode: patientid.DisplayP(pid),
			PanelCount: len(pans),
		}
		if dir != nil {
			if name, ok := dir.Lookup(pid); ok {
				row.FullName = name
			}
		}
		for _, p := range pans {
			row.Panels = append(row.Panels, p.row)
			if p.row.HasCritical {
				row.HasCritical = true
			}
			if row.LastAt == "" || p.row.ReceivedAt > row.LastAt {
				row.LastAt = p.row.ReceivedAt
			}
		}
		if qDigits != "" && !strings.Contains(pid, qDigits) && !strings.Contains(strings.ToLower(row.DisplayCode), strings.ToLower(q)) {
			if row.FullName == "" || !strings.Contains(strings.ToLower(row.FullName), strings.ToLower(q)) {
				continue
			}
		} else if q != "" && qDigits == "" {
			if !strings.Contains(strings.ToLower(row.DisplayCode), strings.ToLower(q)) &&
				!strings.Contains(strings.ToLower(row.FullName), strings.ToLower(q)) {
				continue
			}
		}
		if filter.CriticalOnly && !row.HasCritical {
			continue
		}
		switch filter.Status {
		case "received":
			// all shown are received
		case "repeat":
			ok := false
			for _, p := range row.Panels {
				if p.HasRepeat {
					ok = true
				}
			}
			if !ok {
				continue
			}
		case "incomplete":
			ok := false
			for _, p := range row.Panels {
				if p.Incomplete {
					ok = true
				}
			}
			if !ok {
				continue
			}
		}
		patients = append(patients, row)
	}
	sort.Slice(patients, func(i, j int) bool { return patients[i].LastAt > patients[j].LastAt })
	total := len(patients)
	pages := total / filter.PageSize
	if total%filter.PageSize != 0 {
		pages++
	}
	if pages == 0 {
		pages = 1
	}
	start := (filter.Page - 1) * filter.PageSize
	if start > total {
		start = total
	}
	end := start + filter.PageSize
	if end > total {
		end = total
	}
	return PatientPage{Items: patients[start:end], Page: filter.Page, PageSize: filter.PageSize, Total: total, TotalPages: pages}
}

func GetPanelDetail(lines []ResultLine, patientID, panelCode, day, tz, lang string) PanelDetail {
	cat := labcatalog.MustLoad()
	pan, _ := cat.PanelByCode(panelCode)
	d := PanelDetail{
		PatientID: patientID, DisplayCode: patientid.DisplayP(patientID),
		PanelCode: panelCode, PanelTitle: labcatalog.FormatNameAndCode(pan.Title.Get(lang), panelCode),
	}
	devs := map[string]bool{}
	byCode := map[string][]ResultLine{}
	for _, rl := range lines {
		if rl.Dup || rl.Ignored || rl.PatientID != patientID || rl.PanelCode != panelCode {
			continue
		}
		if day != "" && dayInTZ(rl.ReceivedAt, tz) != day {
			continue
		}
		byCode[rl.ERACode] = append(byCode[rl.ERACode], rl)
		devs[rl.Device] = true
		if d.ReceivedAt == "" || rl.ReceivedAt > d.ReceivedAt {
			d.ReceivedAt = rl.ReceivedAt
		}
	}
	for _, code := range pan.Tests {
		list := byCode[code]
		if len(list) == 0 {
			// try alias
			for k, v := range byCode {
				if cat.ResolveCode(k) == cat.ResolveCode(code) {
					list = v
					break
				}
			}
		}
		sort.Slice(list, func(i, j int) bool { return list[i].ReceivedAt > list[j].ReceivedAt })
		for i, rl := range list {
			if i > 0 {
				// mark older as repeat visually via FlagSource note — keep as-is; UI dims by order
			}
			d.Lines = append(d.Lines, rl)
		}
	}
	d.Devices = keys(devs)
	return d
}

func ListUnmatched(lines []ResultLine, metas []PacketMeta) UnmatchedPage {
	var rows []UnmatchedRow
	seenPkt := map[string]bool{}
	for _, m := range metas {
		if m.IDStatus == "ok" || m.IDStatus == "" {
			continue
		}
		reason := m.IDReason
		if reason == "" {
			if m.IDStatus == "absent" {
				reason = "no_id"
			} else {
				reason = "bad_format"
			}
		}
		rows = append(rows, UnmatchedRow{
			PacketID: m.ID, ReceivedAt: m.ReceivedAt, Device: m.Device,
			Reason: reason, PatientRaw: m.PatientRaw, Count: 1,
			Reviewed: strings.HasPrefix(m.Notes.Comment, "[reviewed] "),
		})
		seenPkt[m.ID] = true
	}
	for _, rl := range lines {
		if !rl.UnknownTest || rl.Ignored || rl.Dup {
			continue
		}
		if rl.IDStatus != "" && rl.IDStatus != "ok" {
			continue // whole packet already unmatched
		}
		rows = append(rows, UnmatchedRow{
			PacketID: rl.PacketID, ReceivedAt: rl.ReceivedAt, Device: rl.Device,
			Reason: "unknown_test", PatientRaw: rl.PatientRaw, RawName: rl.RawName, Count: 1,
		})
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].ReceivedAt > rows[j].ReceivedAt })
	return UnmatchedPage{Items: rows, Total: len(rows)}
}

func dayInTZ(rfc, tz string) string {
	loc, err := time.LoadLocation(tz)
	if err != nil {
		loc = time.UTC
	}
	t, err := time.Parse(time.RFC3339Nano, rfc)
	if err != nil {
		t, err = time.Parse(time.RFC3339, rfc)
		if err != nil {
			return rfc
		}
	}
	return t.In(loc).Format("2006-01-02")
}

func digitsOnly(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func keys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

func uniqueERA(lines []ResultLine) int {
	set := map[string]bool{}
	for _, rl := range lines {
		if rl.ERACode != "" {
			set[rl.ERACode] = true
		}
	}
	return len(set)
}

func deviceAliasMatch(filter, device string) bool {
	f := strings.ToLower(filter)
	d := strings.ToLower(device)
	if strings.Contains(f, "mindray") && strings.Contains(d, "mindray") {
		return true
	}
	if strings.Contains(f, "mythic") && strings.Contains(d, "mythic") {
		return true
	}
	if strings.Contains(f, "finecare") && strings.Contains(d, "finecare") {
		return true
	}
	return false
}
