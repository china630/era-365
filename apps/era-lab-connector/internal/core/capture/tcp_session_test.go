package capture

import (
	"context"
	"crypto/rand"
	"errors"
	"net"
	"sync"
	"testing"
	"time"

	"era/lab-connector/internal/core/store"
)

type failOnceListener struct {
	net.Listener
	mu   sync.Mutex
	left int
}

func (f *failOnceListener) Accept() (net.Conn, error) {
	f.mu.Lock()
	if f.left > 0 {
		f.left--
		f.mu.Unlock()
		return nil, errors.New("accept boom")
	}
	f.mu.Unlock()
	return f.Listener.Accept()
}

func TestAcceptErrorThenConnection(t *testing.T) {
	inner, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer inner.Close()
	ln := &failOnceListener{Listener: inner, left: 1}
	dir := t.TempDir()
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatal(err)
	}
	cipher, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	cfg := Config{Listeners: []ListenerConfig{ApplyDeviceDefaults(ListenerConfig{
		Name: "mindray-hl7", Device: "mindray", Transport: "tcp-server",
		Addr: "127.0.0.1:0", Allow: []string{"127.0.0.1"}, IdleMs: 200,
	})}}
	eng, err := NewEngine(cfg, dir+"/p", dir+"/e", cipher)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go eng.acceptTCP(ctx, cfg.Listeners[0], ln)

	time.Sleep(150 * time.Millisecond)
	conn, err := net.Dial("tcp", inner.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	payload := []byte("MSH|^~\\&|A|B|C|D|20261207120000||ORU^R01|ACC1|P|2.3\rPID|1||P1^^^||\rOBR|1||S1||\rOBX|1|NM|GLU^N||1||||||F|||20261207120000\r")
	wire := append([]byte{0x0b}, payload...)
	wire = append(wire, 0x1c, 0x0d)
	if _, err := conn.Write(wire); err != nil {
		t.Fatal(err)
	}
	buf := make([]byte, 256)
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	n, err := conn.Read(buf)
	if err != nil || n == 0 || buf[0] != 0x0b {
		t.Fatalf("accept error killed the listener: n=%d err=%v", n, err)
	}
}
