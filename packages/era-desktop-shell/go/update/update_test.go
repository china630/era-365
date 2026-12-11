package update

import (
	"crypto/ed25519"
	"encoding/base64"
	"testing"
)

func TestCheckRequiresSignature(t *testing.T) {
	_, priv, err := ed25519.GenerateKey(nil)
	if err != nil {
		t.Fatal(err)
	}
	pub := priv.Public().(ed25519.PublicKey)
	sum := SumHex([]byte("payload"))
	msg := sum + "|0.1.1"
	sig := base64.StdEncoding.EncodeToString(ed25519.Sign(priv, []byte(msg)))
	ok, err := Check("0.1.0", Manifest{Version: "0.1.1", SHA256: sum, Signature: sig}, pub)
	if err != nil || !ok {
		t.Fatalf("ok %v err %v", ok, err)
	}
	_, err = Check("0.1.0", Manifest{Version: "0.1.1", SHA256: sum}, pub)
	if err == nil {
		t.Fatal("missing signature must fail")
	}
	same, err := Check("0.1.1", Manifest{Version: "0.1.1", SHA256: sum, Signature: sig}, pub)
	if err != nil || same {
		t.Fatalf("same version available=%v err=%v", same, err)
	}
}
