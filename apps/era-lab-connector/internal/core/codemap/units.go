package codemap

import "strings"

// lipidMgDLPerMmolL is mmol/L = mg/dL / factor for lipid analytes.
// These conventional clinical factors were not in the repo; they are added
// here next to the existing unit-transform table (fallbackByAnalyte).
// Cholesterol: 38.67, triglycerides: 88.57.
var lipidMgDLPerMmolL = map[string]float64{
	"CHOL": 38.67,
	"TRIG": 88.57,
}

func lipidMgDLToMmolFactor(analyte string) (float64, bool) {
	denom, ok := lipidMgDLPerMmolL[strings.ToUpper(strings.TrimSpace(analyte))]
	if !ok || denom == 0 {
		return 0, false
	}
	return 1 / denom, true
}

func normalizeUnit(u string) string {
	s := strings.ToLower(strings.TrimSpace(u))
	s = strings.Join(strings.Fields(s), "")
	return strings.Trim(s, ".,;")
}

func isMgPerDL(u string) bool {
	n := normalizeUnit(u)
	return n == "mg/dl" || n == "mgdl"
}

func isMmolPerL(u string) bool {
	n := normalizeUnit(u)
	return n == "mmol/l" || n == "mmoll" || n == "mmol"
}

// NeedsMgDLToMmolL is true when the observed unit is mg/dL, the catalog unit
// is mmol/L, and analyte has a built-in lipid conversion factor.
func NeedsMgDLToMmolL(analyte, fromUnit, toUnit string) bool {
	if !isMgPerDL(fromUnit) || !isMmolPerL(toUnit) {
		return false
	}
	_, ok := lipidMgDLToMmolFactor(analyte)
	return ok
}

// ConvertValue applies a known unit conversion when from/to units differ.
// Unknown pairs and already-matching units are left unchanged.
func ConvertValue(analyte, rawValue, fromUnit, toUnit string) (value string, converted bool) {
	if !NeedsMgDLToMmolL(analyte, fromUnit, toUnit) {
		return rawValue, false
	}
	n, ok := parseFloat(rawValue)
	if !ok {
		return rawValue, false
	}
	factor, _ := lipidMgDLToMmolFactor(analyte)
	return formatFloat(n * factor), true
}
