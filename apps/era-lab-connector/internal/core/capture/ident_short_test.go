package capture_test

import (
	"testing"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/patientid"
)

func finecareFrame(obr3 string) []byte {
	// OBR-2 is the cartridge id, OBR-3 is what Finecare puts in the patient slot.
	msg := "MSH|^~\\&|Finecare|||||202612071042||ORU^R01\r" +
		"OBR|1|F20918308|" + obr3 + "\r" +
		"OBX|1|NM|PSA||1.9|ng/mL\r"
	return []byte(msg)
}

func TestFinecareShortSlotIsAbsent(t *testing.T) {
	id := capture.ExtractIdentity("finecare", finecareFrame("1"), capture.EncUTF8)
	if id.Status != patientid.Absent || id.Reason != "suspicious_short_id" || id.Canon != "" {
		t.Fatalf("OBR-3=1: %+v", id)
	}
	id = capture.ExtractIdentity("finecare", finecareFrame("12"), capture.EncUTF8)
	if id.Reason != "suspicious_short_id" {
		t.Fatalf("OBR-3=12: %+v", id)
	}
}

func TestFinecareFourDigitIDOK(t *testing.T) {
	id := capture.ExtractIdentity("finecare", finecareFrame("2721"), capture.EncUTF8)
	if id.Status != patientid.OK || id.Canon != "002721" || id.Reason != "ok" {
		t.Fatalf("OBR-3=2721: %+v", id)
	}
}

func TestMinSignificantSetting(t *testing.T) {
	prev := patientid.MinSignificant()
	patientid.SetMinSignificant(4)
	t.Cleanup(func() { patientid.SetMinSignificant(prev) })
	id := capture.ExtractIdentity("finecare", finecareFrame("272"), capture.EncUTF8)
	if id.Reason != "suspicious_short_id" {
		t.Fatalf("floor 4 should reject 272: %+v", id)
	}
	id = capture.ExtractIdentity("finecare", finecareFrame("2721"), capture.EncUTF8)
	if id.Status != patientid.OK || id.Canon != "002721" {
		t.Fatalf("2721 still ok: %+v", id)
	}
}
