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
}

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
		raw = msg.Get("OBR-3")
		sample = msg.Get("OBR-1")
	} else {
		// mindray and default HL7: PID-2 before ^
		raw = msg.Get("PID-2")
		if i := strings.IndexByte(raw, '^'); i >= 0 {
			raw = raw[:i]
		}
		sample = msg.Get("OBR-3")
	}
	canon, st := patientid.Normalize(raw)
	reason := "ok"
	switch st {
	case patientid.Absent:
		reason = "no_id"
	case patientid.Invalid:
		reason = "bad_format"
	}
	return Identity{Raw: raw, Canon: canon, Status: st, Reason: reason, SampleRef: sample}
}

func extractMythicID(payload []byte) Identity {
	fr, err := mythicc2.ParseFrame(payload)
	if err != nil || fr == nil {
		return Identity{Status: patientid.Absent, Reason: "no_id"}
	}
	raw := fr.PID
	canon, st := patientid.Normalize(raw)
	reason := "ok"
	switch st {
	case patientid.Absent:
		reason = "no_id"
	case patientid.Invalid:
		reason = "bad_format"
	}
	return Identity{Raw: raw, Canon: canon, Status: st, Reason: reason, SampleRef: fr.SID}
}
