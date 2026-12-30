// Package secrets stores device and staff tokens.
// Windows seals them with DPAPI. Other systems use the crypto stub so tests run.
package secrets

import (
	"encoding/json"
	"os"
	"path/filepath"

	"era/desktop-shell/crypto"
)

const entropyLabel = "EraDesktopShell/v1"

// Device holds the desktop registration secret material. The UI never reads it.
type Device struct {
	DeviceID        string `json:"deviceId"`
	Token           string `json:"token"`
	ClaimSecret     string `json:"claimSecret,omitempty"`
	SetupStaffToken string `json:"setupStaffToken,omitempty"`
	StaffToken      string `json:"staffToken,omitempty"`
	Status          string `json:"status,omitempty"`
	StatusReason    string `json:"statusReason,omitempty"`
}

// Store is a directory of sealed blobs.
type Store struct {
	Dir string
}

func NewStore(dataDir string) *Store {
	return &Store{Dir: filepath.Join(dataDir, "secrets")}
}

func (s *Store) path() string { return filepath.Join(s.Dir, "device.bin") }

func seal(v any) ([]byte, error) {
	plain, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	payload := append([]byte(entropyLabel+"\n"), plain...)
	return crypto.ProtectCurrentUser(payload)
}

func unseal(blob []byte, dest any) error {
	plain, err := crypto.UnprotectCurrentUser(blob)
	if err != nil {
		return err
	}
	const prefix = entropyLabel + "\n"
	if len(plain) >= len(prefix) && string(plain[:len(prefix)]) == prefix {
		plain = plain[len(prefix):]
	}
	return json.Unmarshal(plain, dest)
}

// Save writes the device blob.
func (s *Store) Save(d Device) error {
	if err := os.MkdirAll(s.Dir, 0o700); err != nil {
		return err
	}
	b, err := seal(d)
	if err != nil {
		return err
	}
	return os.WriteFile(s.path(), b, 0o600)
}

// Load reads the device blob.
func (s *Store) Load() (Device, error) {
	var out Device
	b, err := os.ReadFile(s.path())
	if err != nil {
		return out, err
	}
	err = unseal(b, &out)
	return out, err
}

// Clear removes the blob.
func (s *Store) Clear() error {
	_ = os.Remove(s.path())
	return nil
}
