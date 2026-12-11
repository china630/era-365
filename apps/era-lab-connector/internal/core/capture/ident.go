package capture

import (
	"strings"

	"era/lab-connector/internal/core/driver/mythicc2"
	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/parser"
	"era/lab-connector/internal/core/patientid"
)

type Identity struct {
	Raw       string
	Canon     string
	Status    patientid.Status
	Reason    string
	SampleRef string
	// Kind is the Mythic frame class (result|connect|startup|ready|cali|unknown); empty for other devices.
	Kind string
}

// ReasonControl marks service frames (Mythic CONNECT/STARTUP): no patient ID is expected.
const ReasonControl = "control"

func ExtractIdentity(device string, payload []byte, enc Encoding) Identity {
	dev := strings.ToLower(device)
	text := DecodeText(payload, enc)
	switch {
	case dev == "mythic":
		return extractMythicID(payload)
	case strings.Contains(text, "MSH|") || framer.DetectProtocol(payload) == framer.ProtoMLLP || framer.DetectProtocol(payload) == framer.ProtoBareHL7:
		return extractHL7ID(dev, payload)
	default:
		return Identity{Status: patientid.Absent, Reason: "no_id"}
	}
}

func extractHL7ID(device string, payload []byte) Identity {
	rawHL7 := normalizeHL7(payload)
	msg, err := parser.ParseHL7(rawHL7)
	if err != nil {
		return Identity{Status: patientid.Absent, Reason: "no_id"}
	}
	var raw, sample string
	if device == "finecare" {
		// Finecare puts the sample key in OBR-3, often "id^rack" or with spaces.
		raw = firstHL7Component(msg.Get("OBR-3"))
		if raw == "" {
			raw = firstHL7Component(msg.Get("OBR-2"))
		}
		sample = firstHL7Component(msg.Get("OBR-3"))
		if sample == "" {
			sample = msg.Get("OBR-1")
		}
	} else {
		// mindray and default HL7: PID-2 before ^
		raw = msg.Get("PID-2")
		if i := strings.IndexByte(raw, '^'); i >= 0 {
			raw = raw[:i]
		}
		sample = msg.Get("OBR-3")
	}
	return finishIdentity(raw, sample, "")
}

func finishIdentity(raw, sample, kind string) Identity {
	if patientid.TooShort(raw) {
		return Identity{Raw: raw, Status: patientid.Absent, Reason: "suspicious_short_id", SampleRef: sample, Kind: kind}
	}
	canon, st := patientid.Normalize(raw)
	reason := "ok"
	switch st {
	case patientid.Absent:
		reason = "no_id"
	case patientid.Invalid:
		reason = "bad_format"
	}
	return Identity{Raw: raw, Canon: canon, Status: st, Reason: reason, SampleRef: sample, Kind: kind}
}

func extractMythicID(payload []byte) Identity {
	fr, err := mythicc2.ParseFrame(payload)
	if err != nil || fr == nil {
		return Identity{Status: patientid.Absent, Reason: "no_id"}
	}
	kind := fr.KindClass()
	if fr.IsControl() {
		// Service frame: not a sample, so the ID is not "absent".
		return Identity{Reason: ReasonControl, Kind: kind}
	}
	pid := strings.TrimSpace(fr.PID)
	if _, st := patientid.Normalize(pid); st != patientid.OK {
		if sid := strings.TrimSpace(fr.SID); sid != "" {
			pid = sid
		}
	}
	return finishIdentity(pid, fr.SID, kind)
}

func firstHL7Component(field string) string {
	s := strings.TrimSpace(field)
	if i := strings.IndexByte(s, '^'); i >= 0 {
		s = s[:i]
	}
	return strings.Join(strings.Fields(s), "")
}
