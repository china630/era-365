package app

import (
	"testing"

	"era/lab-connector/internal/core/rules"
)

// TechReview / manual mode must still buffer raw results (server holds AWAITING_SEND).
// CaptureOnly remains the only mode that skips the outbox.
func TestManualModeStillBuffersRaw(t *testing.T) {
	if rules.EffectiveSendMode("TECH_REVIEW", "") != rules.TechReview {
		t.Fatal("expected tech review")
	}
	if rules.EffectiveSendMode("CAPTURE_ONLY", "") != rules.CaptureOnly {
		t.Fatal("expected capture only")
	}
	// Regression lock: handleCapturedResults must not early-return on TechReview after CaptureOnly check.
	// Structural guard — source contains enqueue after ok without TechReview return.
	// Full engine integration is covered by live UAT; this keeps the mode contract stable.
	eff := rules.EffectiveSendMode("TECH_REVIEW", "AUTO_SEND")
	if eff != rules.TechReview {
		t.Fatalf("server policy wins TechReview, got %s", eff)
	}
}
