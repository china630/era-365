package capture

import (
	"strings"
	"testing"
	"time"
)

func TestResultIdentityDedupe(t *testing.T) {
	a := []byte("MSH|^~\\&|A|B|C|D|20261207120000||ORU^R01|MSG1|P|2.3\rPID|1||P1^^^||\rOBR|1||SMP1||^^^|||20261207120000\rOBX|1|NM|GLU^Glucose||5.5||||||F|||20261207120000\r")
	sameObsNewControl := []byte("MSH|^~\\&|A|B|C|D|20261207120100||ORU^R01|MSG2|P|2.3\rPID|1||P1^^^||\rOBR|1||SMP1||^^^|||20261207120000\rOBX|1|NM|GLU^Glucose||5.5||||||F|||20261207120000\r")
	other := []byte("MSH|^~\\&|A|B|C|D|20261207130000||ORU^R01|MSG3|P|2.3\rPID|1||P1^^^||\rOBR|1||SMP1||^^^|||20261207130000\rOBX|1|NM|GLU^Glucose||6||||||F|||20261207130000\r")
	keysA := ResultIdentityKeys("mindray", a)
	if len(keysA) < 2 || !strings.Contains(joinDupKeys(keysA), "msh10|MSG1") {
		t.Fatalf("keys %v", keysA)
	}
	d := newDupIndex(nil)
	now := time.Now().UTC()
	if seen, _ := d.Seen(keysA); seen {
		t.Fatal("empty index")
	}
	d.Remember(keysA, "cap1", now)
	if seen, of := d.Seen(ResultIdentityKeys("mindray", sameObsNewControl)); !seen || of != "cap1" {
		t.Fatalf("resend should match sample+test+time seen=%v of=%s", seen, of)
	}
	if seen, _ := d.Seen(ResultIdentityKeys("mindray", other)); seen {
		t.Fatal("different timestamp must not be a duplicate")
	}
}

func TestLinkWatchThreshold(t *testing.T) {
	var w LinkWatch
	now := time.Date(2026, 12, 7, 10, 0, 0, 0, time.UTC)
	up := []DeviceStatus{{Name: "finecare-tcp", Status: "connected", Link: "connected", ConnectedAt: now.Format(time.RFC3339Nano)}}
	if n := w.Observe(up, now, 10*time.Minute); len(n) != 0 {
		t.Fatalf("connect %v", n)
	}
	downAt := now.Add(time.Minute)
	down := []DeviceStatus{{Name: "finecare-tcp", Status: "listening", Link: "disconnected", DisconnectedAt: downAt.Format(time.RFC3339Nano)}}
	if n := w.Observe(down, downAt.Add(9*time.Minute), 10*time.Minute); len(n) != 0 {
		t.Fatalf("early %v", n)
	}
	n := w.Observe(down, downAt.Add(10*time.Minute), 10*time.Minute)
	if len(n) != 1 || n[0].Kind != "offline" {
		t.Fatalf("offline %v", n)
	}
	if again := w.Observe(down, downAt.Add(30*time.Minute), 10*time.Minute); len(again) != 0 {
		t.Fatalf("repeat %v", again)
	}
	back := w.Observe(up, downAt.Add(40*time.Minute), 10*time.Minute)
	if len(back) != 1 || back[0].Kind != "online" {
		t.Fatalf("online %v", back)
	}
}
