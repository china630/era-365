package ordermatch

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"era/lab-connector/internal/core/patientid"
)

type CandidateOrder struct {
	ID        string
	RefCode   string
	Status    string
	UpdatedAt time.Time
	Analytes  []string // ERA codes on order items
}

type Decision struct {
	OrderID string
	Reason  string // ok | no_order | ambiguous_order | not_collected | bad_id
}

// MatchPatientID picks a lab order for device patient id (6 digits or P-code).
// Prefer barcode path elsewhere; this is patient-ref matching only.
func MatchPatientID(rawID string, orders []CandidateOrder, deviceAnalytes []string) Decision {
	canon, st := patientid.Normalize(rawID)
	if st != patientid.OK {
		return Decision{Reason: "bad_id"}
	}
	want := "P-" + canon
	var pool []CandidateOrder
	for _, o := range orders {
		if !strings.EqualFold(o.RefCode, want) {
			continue
		}
		switch o.Status {
		case "COLLECTED", "IN_PROGRESS", "RESULT_READY":
			pool = append(pool, o)
		case "ORDERED":
			// wait for collect
		}
	}
	if len(pool) == 0 {
		for _, o := range orders {
			if strings.EqualFold(o.RefCode, want) && o.Status == "ORDERED" {
				return Decision{Reason: "not_collected"}
			}
		}
		return Decision{Reason: "no_order"}
	}
	dev := setOf(deviceAnalytes)
	var scored []CandidateOrder
	for _, o := range pool {
		if overlap(dev, o.Analytes) >= 1 || len(deviceAnalytes) == 0 {
			scored = append(scored, o)
		}
	}
	if len(scored) == 0 {
		return Decision{Reason: "no_order"}
	}
	sort.Slice(scored, func(i, j int) bool {
		return scored[i].UpdatedAt.After(scored[j].UpdatedAt)
	})
	// Ambiguous if two share same UpdatedAt day and equal analyte overlap — use strict: >1 after filter.
	if len(scored) > 1 {
		top := scored[0]
		equals := 1
		for i := 1; i < len(scored); i++ {
			if scored[i].UpdatedAt.Equal(top.UpdatedAt) && overlap(dev, scored[i].Analytes) == overlap(dev, top.Analytes) {
				equals++
			}
		}
		if equals > 1 {
			return Decision{Reason: "ambiguous_order"}
		}
	}
	return Decision{OrderID: scored[0].ID, Reason: "ok"}
}

func DisplayP(canon string) string {
	return fmt.Sprintf("P-%s", canon)
}

func setOf(xs []string) map[string]struct{} {
	m := make(map[string]struct{}, len(xs))
	for _, x := range xs {
		m[strings.ToUpper(strings.TrimSpace(x))] = struct{}{}
	}
	return m
}

func overlap(dev map[string]struct{}, order []string) int {
	n := 0
	for _, a := range order {
		if _, ok := dev[strings.ToUpper(strings.TrimSpace(a))]; ok {
			n++
		}
	}
	return n
}
