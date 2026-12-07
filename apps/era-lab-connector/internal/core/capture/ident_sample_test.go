package capture

import (
	"testing"

	"era/lab-connector/internal/core/patientid"
)

func TestFinecareSampleIDIgnoresSpacesAndComponent(t *testing.T) {
	patientid.SetMinSignificant(3)
	payload := []byte("MSH|^~\\&|Finecare|FS||^^|20261207120000||ORU^R01|1|P|2.4\rOBR|1|| 002721 ^rack\rOBX|1|NM|VITD|Vit D|20|ng/mL||||F\r")
	id := ExtractIdentity("finecare", payload, EncUTF8)
	if id.Canon != "002721" || id.Status != patientid.OK {
		t.Fatalf("finecare id %+v", id)
	}
	if id.SampleRef != "002721" {
		t.Fatalf("sample %q", id.SampleRef)
	}
}

func TestMythicFallsBackToSIDWhenPIDEmpty(t *testing.T) {
	patientid.SetMinSignificant(3)
	body := []byte("MYTHIC 1;;RESULT\rDATE;02/12/2026\rTIME;10:00:00\rMODE;NORMAL\rUNIT;1\rSEQ;1;0\rSID;002615\rPID;\rID;\rTYPE;STANDARD\rTEST;WBC\rOPERATOR;\r")
	id := ExtractIdentity("mythic", body, EncUTF8)
	if id.Canon != "002615" {
		t.Fatalf("mythic %+v", id)
	}
}
