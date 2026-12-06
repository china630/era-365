package rules

import "testing"

func TestEffectiveSendMode(t *testing.T) {
	if EffectiveSendMode("AUTO_SEND", "manual") != AutoSend {
		t.Fatal("server auto ignores local manual")
	}
	if EffectiveSendMode("TECH_REVIEW", "auto") != TechReview {
		t.Fatal("server manual ignores local auto")
	}
	if EffectiveSendMode("CAPTURE_ONLY", "auto") != CaptureOnly {
		t.Fatal("capture only")
	}
	if EffectiveSendMode("AUTO_SEND", "") != AutoSend {
		t.Fatal("empty local keeps server auto")
	}
	if EffectiveSendMode("", "") != TechReview {
		t.Fatal("empty server => manual default")
	}
	if EffectiveSendMode("", "AUTO_SEND") != TechReview {
		t.Fatal("empty server ignores local")
	}
}
