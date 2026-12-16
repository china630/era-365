package app

import (
	"context"
	"log/slog"
	"path/filepath"
	"strings"
	"time"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/devicetype"
	"era/lab-connector/internal/core/eraapi"
)

// listenerSyncPayload reports the live listener. It does not send sendMode.
// Addr and ACK are the values already in capture.yaml so a create echoes the live port.
func listenerSyncPayload(listeners []capture.ListenerConfig) []eraapi.ListenerSyncRow {
	out := make([]eraapi.ListenerSyncRow, 0, len(listeners))
	for _, l := range listeners {
		name := strings.TrimSpace(l.Name)
		if name == "" {
			continue
		}
		if l.Enabled != nil && !*l.Enabled {
			continue
		}
		out = append(out, eraapi.ListenerSyncRow{
			Name:         name,
			Device:       l.Device,
			Driver:       l.Driver,
			DeviceTypeID: devicetype.Infer(l.Name, l.Device, l.Driver),
			Transport:    l.Transport,
			Addr:         l.Addr,
			Ack:          l.Ack,
			Encoding:     l.Encoding,
			Framer:       l.Framer,
		})
	}
	return out
}

// bindSyncedDeviceIDs writes clinic ids onto listeners that do not have one yet.
// It never copies addr, ACK, or send mode from the response.
func bindSyncedDeviceIDs(listeners []capture.ListenerConfig, devices []eraapi.ListenerSyncDevice) (out []capture.ListenerConfig, changed bool) {
	byName := map[string]string{}
	for _, d := range devices {
		n := strings.ToLower(strings.TrimSpace(d.Name))
		if n == "" || strings.TrimSpace(d.ID) == "" {
			continue
		}
		byName[n] = d.ID
	}
	out = append([]capture.ListenerConfig(nil), listeners...)
	for i := range out {
		if strings.TrimSpace(out[i].EraDeviceID) != "" {
			continue
		}
		id := byName[strings.ToLower(strings.TrimSpace(out[i].Name))]
		if id == "" {
			continue
		}
		out[i].EraDeviceID = id
		changed = true
	}
	return out, changed
}

// syncListenersFromServer upserts local listeners and stores returned ids.
// A failed sync leaves capture.yaml and the running listeners untouched.
func (s *ConnectorService) syncListenersFromServer(client *eraapi.MachineClient) {
	if client == nil {
		return
	}
	s.mu.RLock()
	payload := listenerSyncPayload(s.captureCfg.Listeners)
	s.mu.RUnlock()
	if len(payload) == 0 {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	res, err := client.SyncListeners(ctx, payload)
	if err != nil || res == nil {
		slog.Warn("listener sync", "err", err)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	next, changed := bindSyncedDeviceIDs(s.captureCfg.Listeners, res.Devices)
	if !changed {
		return
	}
	s.captureCfg.Listeners = next
	path := filepath.Join(s.exeDir, "capture.yaml")
	if err := appconfig.SaveCapture(path, s.captureCfg, !s.captureSaved); err != nil {
		slog.Warn("save capture after listener sync", "err", err)
		return
	}
	s.captureSaved = true
}
