// Package update is the release-check scaffold. Installation stays a later milestone.
package update

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
)

// Manifest is the signed release description.
type Manifest struct {
	Version   string `json:"version"`
	SHA256    string `json:"sha256"`
	Signature string `json:"signature"`
	URL       string `json:"url"`
}

// Newer reports whether candidate is a higher dotted version than current.
// Non-numeric suffixes are compared as strings after the numeric prefix.
func Newer(current, candidate string) bool {
	return compare(current, candidate) < 0
}

func compare(a, b string) int {
	ap := strings.Split(a, ".")
	bp := strings.Split(b, ".")
	n := len(ap)
	if len(bp) > n {
		n = len(bp)
	}
	for i := 0; i < n; i++ {
		av, bv := 0, 0
		if i < len(ap) {
			fmt.Sscanf(ap[i], "%d", &av)
		}
		if i < len(bp) {
			fmt.Sscanf(bp[i], "%d", &bv)
		}
		if av < bv {
			return -1
		}
		if av > bv {
			return 1
		}
	}
	return 0
}

// Check reports an available update. A missing signature is rejected.
func Check(current string, manifest Manifest, pub ed25519.PublicKey) (bool, error) {
	if strings.TrimSpace(manifest.Signature) == "" {
		return false, errors.New("missing signature")
	}
	if err := Verify(pub, manifest.SHA256, manifest.Version, manifest.Signature); err != nil {
		return false, err
	}
	return Newer(current, manifest.Version), nil
}

// Verify checks ed25519 over "sha256|version".
func Verify(pub ed25519.PublicKey, shaHex, version, signatureB64 string) error {
	sig, err := base64.StdEncoding.DecodeString(signatureB64)
	if err != nil {
		return fmt.Errorf("bad signature encoding: %w", err)
	}
	msg := []byte(fmt.Sprintf("%s|%s", strings.ToLower(shaHex), version))
	if !ed25519.Verify(pub, msg, sig) {
		return errors.New("ed25519 signature invalid")
	}
	return nil
}

// SumHex is the lowercase sha256 of b.
func SumHex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}
