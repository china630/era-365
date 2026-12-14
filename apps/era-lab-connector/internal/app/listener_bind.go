package app

import (
	"strings"

	"era/lab-connector/internal/core/capture"
)

type eraBindDevice struct {
	ID           string
	Name         string
	Vendor       string
	Model        string
	Protocol     string
	DeviceTypeID string
}

func normBind(s string) string {
	return strings.ToLower(strings.TrimSpace(s))
}

func uniqueDevice(rows []eraBindDevice) (eraBindDevice, bool) {
	if len(rows) != 1 {
		return eraBindDevice{}, false
	}
	return rows[0], true
}

// autoBindListeners fills EraDeviceID only when the server device has the same
// listener name. A shared device type, vendor, or protocol is not an identity.
// Ambiguous names stay unbound. Port and ACK are not copied.
func autoBindListeners(listeners []capture.ListenerConfig, devices []eraBindDevice) (out []capture.ListenerConfig, changed bool) {
	out = append([]capture.ListenerConfig(nil), listeners...)
	for i := range out {
		if strings.TrimSpace(out[i].EraDeviceID) != "" {
			continue
		}
		if id, ok := matchListenerDevice(out[i], devices); ok {
			out[i].EraDeviceID = id
			changed = true
		}
	}
	return out, changed
}

func matchListenerDevice(l capture.ListenerConfig, devices []eraBindDevice) (string, bool) {
	names := []string{normBind(l.Name), normBind(l.Device)}
	var byName []eraBindDevice
	for _, d := range devices {
		n := normBind(d.Name)
		if n == "" {
			continue
		}
		for _, want := range names {
			if want != "" && want == n {
				byName = append(byName, d)
				break
			}
		}
	}
	if hit, ok := uniqueDevice(byName); ok {
		return hit.ID, true
	}
	return "", false
}

// applyServerListenerFields copies transport, allow list, encoding, and framer.
// The live port (Addr) and ACK are never replaced by the server copy.
func applyServerListenerFields(l *capture.ListenerConfig, transport string, allow []string, encoding, framer string) bool {
	if l.LocalOverride {
		return false
	}
	changed := false
	if transport != "" && l.Transport != transport {
		l.Transport = transport
		changed = true
	}
	if allow != nil {
		l.Allow = append([]string(nil), allow...)
		changed = true
	}
	if encoding != "" && l.Encoding != encoding {
		l.Encoding = encoding
		changed = true
	}
	if framer != "" && l.Framer != framer {
		l.Framer = framer
		changed = true
	}
	return changed
}
