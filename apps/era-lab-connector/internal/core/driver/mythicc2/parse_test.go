package mythicc2_test

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/driver/mythicc2"
)

func TestParseTruncatedLabFixtures(t *testing.T) {
	dir := filepath.Join("..", "..", "capture", "testdata", "lab-2026-12-02")
	cases := []struct {
		file string
		sid  string
		pid  string
	}{
		{"cap_6aeeff61423af136.bin", "002683", "P002683"},
		{"cap_aa5369a53cf90668.bin", "002684", "P002684"},
	}
	for _, tc := range cases {
		b, err := os.ReadFile(filepath.Join(dir, tc.file))
		if err != nil {
			t.Fatalf("copy fixtures from the lab export (see testdata README): %v", err)
		}
		fr, err := mythicc2.ParseFrame(b)
		if err != nil {
			t.Fatal(err)
		}
		if fr.Complete {
			t.Fatalf("%s: expected truncated Complete=false", tc.file)
		}
		if fr.SID != tc.sid || fr.PID != tc.pid {
			t.Fatalf("%s sid/pid %q/%q", tc.file, fr.SID, fr.PID)
		}
		if len(fr.Params) < 15 {
			t.Fatalf("%s params %d", tc.file, len(fr.Params))
		}
		if fr.CRC.Status != "crc_unverified" {
			t.Fatalf("%s crc %q", tc.file, fr.CRC.Status)
		}
	}
}

func TestParseFullSyntheticCRC(t *testing.T) {
	body := []byte("MYTHIC 1;;RESULT\rDATE;02/12/2026\rTIME;10:00:00\rMODE;NORMAL\rUNIT;1\rSEQ;1;0\rSID;002615\rPID;002615\rID;\rTYPE;STANDARD\rTEST;LMG\rOPERATOR;\r" +
		"WBC;6.3  ;;;2.0  ;4.0  ;12.0 ;15.0  \rRBC;4.5  ;;;3.5  ;4.0  ;5.5  ;6.0  \r" +
		"WBC CURVE;0;1;2\r*THRESHOLDS;x\rALARMS;\rINTERPRETIVE_FLAGS;\r")
	// Candidate A: bytes before END_RESULT line.
	sum := mythicc2.CRC16(body)
	full := append(append([]byte{}, body...), []byte(fmt.Sprintf("END_RESULT;%04X\r", sum))...)
	fr, err := mythicc2.ParseFrame(full)
	if err != nil {
		t.Fatal(err)
	}
	if !fr.Complete {
		t.Fatal("complete")
	}
	if fr.CRC.Status != "crc_ok" {
		t.Fatalf("crc %q detail %q", fr.CRC.Status, fr.CRC.Detail)
	}
	bad := append(append([]byte{}, body...), []byte("END_RESULT;DEAD\r")...)
	fr2, err := mythicc2.ParseFrame(bad)
	if err != nil {
		t.Fatal(err)
	}
	if fr2.CRC.Status != "crc_unverified" {
		t.Fatalf("want crc_unverified got %q", fr2.CRC.Status)
	}
}
