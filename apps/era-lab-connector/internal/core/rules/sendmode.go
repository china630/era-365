package rules

import "strings"

// EffectiveSendMode uses server policy only (v0.4.6+). Local override is ignored.
func EffectiveSendMode(server, local string) Mode {
	_ = local
	if strings.TrimSpace(server) == "" {
		return TechReview
	}
	return normalizeMode(server)
}

// NormalizeSendMode maps free-form mode strings to Mode.
func NormalizeSendMode(m string) Mode { return normalizeMode(m) }

func normalizeMode(m string) Mode {
	switch strings.ToUpper(strings.TrimSpace(m)) {
	case "AUTO", "AUTO_SEND", "AUTO_PUBLISH":
		// TODO(verify): AUTO_PUBLISH maps to auto-send without auto-publish in 0.3;
		// wire real publish after lab confirms whitelist + QC rules.
		return AutoSend
	case "MANUAL", "TECH_REVIEW":
		return TechReview
	case "CAPTURE_ONLY", "RECEIVE_ONLY", "YALNIZ":
		return CaptureOnly
	default:
		return TechReview
	}
}

// Softness returns 0=auto, 1=manual, 2=capture for comparison.
func Softness(m Mode) int {
	switch m {
	case AutoSend:
		return 0
	case TechReview:
		return 1
	default:
		return 2
	}
}
