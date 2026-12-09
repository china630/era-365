package capture

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
	"sync"
	"time"

	"era/lab-connector/internal/core/driver/mythicc2"
	"era/lab-connector/internal/core/parser"
)

type dupIndex struct {
	mu    sync.Mutex
	byKey map[string]dupEntry
}

type dupEntry struct {
	ID string
	At time.Time
}

func newDupIndex(metas []PacketMeta) *dupIndex {
	d := &dupIndex{byKey: map[string]dupEntry{}}
	cutoff := time.Now().UTC().Add(-24 * time.Hour)
	for _, m := range metas {
		if m.DupKey == "" || m.ID == "" {
			continue
		}
		at, err := time.Parse(time.RFC3339Nano, m.ReceivedAt)
		if err != nil {
			continue
		}
		if at.Before(cutoff) {
			continue
		}
		for _, key := range splitDupKeys(m.DupKey) {
			if _, ok := d.byKey[key]; !ok {
				d.byKey[key] = dupEntry{ID: m.ID, At: at}
			}
		}
	}
	return d
}

// Seen reports whether any identity key was already committed. It does not insert.
func (d *dupIndex) Seen(keys []string) (bool, string) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.prune()
	for _, key := range keys {
		if key == "" {
			continue
		}
		if e, ok := d.byKey[key]; ok {
			return true, e.ID
		}
	}
	return false, ""
}

// Remember commits identity keys after the result is durable and will be ACKed.
func (d *dupIndex) Remember(keys []string, id string, at time.Time) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.prune()
	for _, key := range keys {
		if key == "" {
			continue
		}
		if _, ok := d.byKey[key]; ok {
			continue
		}
		d.byKey[key] = dupEntry{ID: id, At: at}
	}
}

func (d *dupIndex) prune() {
	cutoff := time.Now().UTC().Add(-24 * time.Hour)
	for k, e := range d.byKey {
		if e.At.Before(cutoff) {
			delete(d.byKey, k)
		}
	}
}

func (d *dupIndex) Check(key, id string, at time.Time) (dup bool, of string) {
	keys := splitDupKeys(key)
	if seen, of := d.Seen(keys); seen {
		return true, of
	}
	d.Remember(keys, id, at)
	return false, ""
}

const dupKeySep = "\x1e"

func splitDupKeys(joined string) []string {
	if joined == "" {
		return nil
	}
	parts := strings.Split(joined, dupKeySep)
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}

func joinDupKeys(keys []string) string {
	return strings.Join(keys, dupKeySep)
}

// DupKey is the stored identity of one complete message (control id and sample+test+time).
func DupKey(device string, payload []byte) string {
	return joinDupKeys(ResultIdentityKeys(device, payload))
}

// ResultIdentityKeys identifies a result so a wake-up resend does not create a second ERA row.
// A hit on the HL7 control id (MSH-10) or on sample+test+timestamp is the same result.
func ResultIdentityKeys(device string, payload []byte) []string {
	dev := strings.ToLower(strings.TrimSpace(device))
	if msg, err := parser.ParseHL7(normalizeHL7(payload)); err == nil {
		var keys []string
		if id := strings.TrimSpace(msg.ControlID()); id != "" {
			keys = append(keys, dev+"|msh10|"+id)
		}
		sample := ""
		obrTime := ""
		if obrs := msg.SegmentsOf("OBR"); len(obrs) > 0 {
			obr2 := strings.TrimSpace(parser.GetFrom(obrs[0], "OBR-2"))
			obr3 := strings.TrimSpace(parser.GetFrom(obrs[0], "OBR-3"))
			// Finecare OBR-3 is the on-screen slot (often "1"). The cartridge
			// id in OBR-2 is the sample a resend must match.
			if dev == "finecare" && obr2 != "" {
				sample = obr2
			} else {
				sample = obr3
				if sample == "" {
					sample = obr2
				}
			}
			obrTime = strings.TrimSpace(parser.GetFrom(obrs[0], "OBR-7"))
		}
		if sample == "" {
			sample = strings.TrimSpace(msg.Get("PID-3"))
		}
		mshTime := strings.TrimSpace(msg.Get("MSH-7"))
		for _, obx := range msg.SegmentsOf("OBX") {
			test := strings.TrimSpace(parser.GetFrom(obx, "OBX-3"))
			ts := strings.TrimSpace(parser.GetFrom(obx, "OBX-14"))
			if ts == "" {
				ts = obrTime
			}
			if ts == "" {
				ts = mshTime
			}
			if sample != "" && test != "" && ts != "" {
				keys = append(keys, dev+"|obs|"+sample+"|"+test+"|"+ts)
			}
		}
		if len(keys) > 0 {
			return keys
		}
	}
	if fr, err := mythicc2.ParseFrame(payload); err == nil && fr != nil {
		sid := strings.TrimSpace(fr.SID)
		if sid == "" {
			sid = strings.TrimSpace(fr.SEQ)
		}
		if sid != "" && fr.Date != "" && fr.Time != "" {
			if len(fr.Params) == 0 {
				return []string{fmt.Sprintf("%s|mythic|%s|%s|%s", dev, sid, fr.Date, fr.Time)}
			}
			keys := make([]string, 0, len(fr.Params))
			for _, p := range fr.Params {
				if strings.TrimSpace(p.Code) == "" {
					continue
				}
				keys = append(keys, fmt.Sprintf("%s|mythic|%s|%s|%s %s", dev, sid, p.Code, fr.Date, fr.Time))
			}
			if len(keys) > 0 {
				return keys
			}
		}
	}
	sum := sha256.Sum256(payload)
	return []string{dev + "|sha|" + hex.EncodeToString(sum[:])}
}
