package devicetype

import "strings"

// Type is one stable equipment id shared with the clinic dictionary.
type Type struct {
	ID       string
	Vendor   string
	Model    string
	Driver   string
	Protocol string
	Keys     []string
}

// Catalog is the connector's copy of the clinic device-type ids.
// First matching key wins. bc-6000 is listed before the broader Mindray keys.
var Catalog = []Type{
	{ID: "orphee.mythic18", Vendor: "Orphee", Model: "Mythic 18", Driver: "mythic-c2", Protocol: "mythic-c2", Keys: []string{"mythic", "mythic-c2", "mythic-18", "mythic18"}},
	{ID: "mindray.bc-6000", Vendor: "Mindray", Model: "BC-6000", Driver: "hl7-generic", Protocol: "HL7", Keys: []string{"bc-6000", "bc-6200", "bc6000"}},
	{ID: "mindray.bs-series", Vendor: "Mindray", Model: "BS-240Pro", Driver: "hl7-generic", Protocol: "HL7", Keys: []string{"mindray-hl7", "mindray", "bs-240", "bs-480", "bs240"}},
	{ID: "wondfo.finecare-plus", Vendor: "Wondfo", Model: "Finecare Plus", Driver: "hl7-generic", Protocol: "HL7", Keys: []string{"finecare-plus", "finecare plus"}},
	{ID: "wondfo.finecare-fs114", Vendor: "Wondfo", Model: "Finecare FS-114", Driver: "hl7-generic", Protocol: "HL7", Keys: []string{"finecare-tcp", "finecare", "fs-114", "fs114"}},
}

// Infer returns the stable id for a listener name, driver, or vendor/model/protocol blob.
func Infer(parts ...string) string {
	blob := strings.ToLower(strings.Join(parts, " "))
	if blob == "" {
		return ""
	}
	for _, t := range Catalog {
		for _, k := range t.Keys {
			if strings.Contains(blob, k) {
				return t.ID
			}
		}
	}
	return ""
}

// ByID returns the catalog row.
func ByID(id string) (Type, bool) {
	for _, t := range Catalog {
		if t.ID == id {
			return t, true
		}
	}
	return Type{}, false
}
