package devicetype

import "testing"

func TestInferLiveListeners(t *testing.T) {
	cases := []struct {
		parts []string
		want  string
	}{
		{[]string{"mythic-18-tcp", "mythic-c2", "Mythic", "Mythic-C2"}, "orphee.mythic18"},
		{[]string{"Mythic 18", "mythic-c2 (CRC16/MODBUS)"}, "orphee.mythic18"},
		{[]string{"mindray-hl7", "hl7-generic"}, "mindray.bs-series"},
		{[]string{"BC-6000"}, "mindray.bc-6000"},
		{[]string{"finecare-tcp"}, "wondfo.finecare-fs114"},
		{[]string{"finecare-plus"}, "wondfo.finecare-plus"},
	}
	for _, tc := range cases {
		if got := Infer(tc.parts...); got != tc.want {
			t.Fatalf("%v → %s, want %s", tc.parts, got, tc.want)
		}
	}
}
