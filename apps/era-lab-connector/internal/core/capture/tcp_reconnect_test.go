package capture_test

import (
	"context"
	"crypto/rand"
	"fmt"
	"io"
	"net"
	"sync"
	"testing"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/store"
)

func mllpHL7(control, sample, test, ts, value string) []byte {
	body := fmt.Sprintf("MSH|^~\\&|A|B|C|D|%s||ORU^R01|%s|P|2.3\rPID|1||%s^^^||\rOBR|1||%s||^^^|||%s\rOBX|1|NM|%s^Name||%s||||||F|||%s\r",
		ts, control, sample, sample, ts, test, value, ts)
	return framer.Wrap([]byte(body))
}

type captureHarness struct {
	eng    *capture.Engine
	cancel context.CancelFunc
	mu     sync.Mutex
	queued []string
	block  chan struct{}
	fail   bool
}

func newHarness(t *testing.T, connIdle int) *captureHarness {
	t.Helper()
	dir := t.TempDir()
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatal(err)
	}
	cipher, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	cfg := capture.Config{Listeners: []capture.ListenerConfig{
		capture.ApplyDeviceDefaults(capture.ListenerConfig{
			Name: "mindray-hl7", Device: "mindray", Transport: "tcp-server",
			Addr: "127.0.0.1:0", Allow: []string{"127.0.0.1"},
			IdleMs: 200, ConnIdleSec: connIdle,
		}),
	}}
	eng, err := capture.NewEngine(cfg, dir+"/p", dir+"/e", cipher)
	if err != nil {
		t.Fatal(err)
	}
	h := &captureHarness{eng: eng, block: make(chan struct{})}
	close(h.block)
	eng.SetOnResult(func(meta capture.PacketMeta, wire []byte) error {
		<-h.block
		if meta.Dup || !meta.Complete {
			return nil
		}
		h.mu.Lock()
		defer h.mu.Unlock()
		if h.fail {
			return fmt.Errorf("disk full")
		}
		h.queued = append(h.queued, meta.DupKey)
		return nil
	})
	ctx, cancel := context.WithCancel(context.Background())
	h.cancel = cancel
	if err := eng.Start(ctx); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cancel()
		eng.Stop()
	})
	return h
}

func (h *captureHarness) addr(t *testing.T) string {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		for _, d := range h.eng.ListDevices() {
			if d.Name == "mindray-hl7" && d.Addr != "" && d.Addr != "127.0.0.1:0" && d.Status != "error" && d.Status != "starting" {
				return d.Addr
			}
		}
		time.Sleep(15 * time.Millisecond)
	}
	t.Fatalf("listener not up: %+v", h.eng.ListDevices())
	return ""
}

func (h *captureHarness) status(t *testing.T) capture.DeviceStatus {
	t.Helper()
	for _, d := range h.eng.ListDevices() {
		if d.Name == "mindray-hl7" {
			return d
		}
	}
	t.Fatal("missing device")
	return capture.DeviceStatus{}
}

func readACK(t *testing.T, conn net.Conn) {
	t.Helper()
	buf := make([]byte, 4096)
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	n, err := conn.Read(buf)
	if err != nil || n == 0 || buf[0] != framer.SB {
		t.Fatalf("ACK err=%v n=%d", err, n)
	}
}

func TestSilentDropSameIPReconnect(t *testing.T) {
	h := newHarness(t, 0)
	addr := h.addr(t)
	c1, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer c1.Close()
	if _, err := c1.Write(mllpHL7("MSG1", "SMP1", "GLU", "20261207120000", "5.5")); err != nil {
		t.Fatal(err)
	}
	readACK(t, c1)
	// Leave c1 open: no FIN. A wake-up from the same address must replace it.
	c2, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer c2.Close()
	if _, err := c2.Write(mllpHL7("MSG2", "SMP2", "GLU", "20261207130000", "6.1")); err != nil {
		t.Fatal(err)
	}
	readACK(t, c2)
	_ = c1.SetReadDeadline(time.Now().Add(time.Second))
	if _, err := c1.Read(make([]byte, 8)); err == nil {
		t.Fatal("stale session still open")
	}
	st := h.status(t)
	if st.Status != "connected" || st.Link != "connected" || st.ConnectedAt == "" {
		t.Fatalf("status %+v", st)
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(h.queued) != 2 {
		t.Fatalf("queued %d", len(h.queued))
	}
}

func TestMidMessageDropResendAndDuplicate(t *testing.T) {
	h := newHarness(t, 0)
	addr := h.addr(t)
	partial := mllpHL7("MSG9", "SMP9", "GLU", "20261207140000", "4.2")
	c1, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := c1.Write(partial[:len(partial)/2]); err != nil {
		t.Fatal(err)
	}
	_ = c1.Close()
	time.Sleep(200 * time.Millisecond)
	pkts := h.eng.ListPackets()
	if len(pkts) != 1 || pkts[0].Complete || pkts[0].AckSent {
		t.Fatalf("partial must be saved without ACK: %+v", pkts)
	}

	full := mllpHL7("MSG9", "SMP9", "GLU", "20261207140000", "4.2")
	c2, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer c2.Close()
	if _, err := c2.Write(full); err != nil {
		t.Fatal(err)
	}
	readACK(t, c2)

	c3, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer c3.Close()
	// Same sample+test+timestamp, new control id: still one result.
	if _, err := c3.Write(mllpHL7("MSG9B", "SMP9", "GLU", "20261207140000", "4.2")); err != nil {
		t.Fatal(err)
	}
	readACK(t, c3)
	time.Sleep(50 * time.Millisecond)

	h.mu.Lock()
	if len(h.queued) != 1 {
		t.Fatalf("resend duplicated queue: %d", len(h.queued))
	}
	h.mu.Unlock()
	var acked, dups int
	for _, p := range h.eng.ListPackets() {
		if p.AckSent {
			acked++
		}
		if p.Dup {
			dups++
		}
	}
	if acked != 2 || dups < 1 {
		t.Fatalf("acked=%d dups=%d pkts=%d", acked, dups, len(h.eng.ListPackets()))
	}
}

func TestPersistBeforeACK(t *testing.T) {
	h := newHarness(t, 0)
	addr := h.addr(t)
	h.block = make(chan struct{})
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if _, err := conn.Write(mllpHL7("MSGA", "SMPA", "GLU", "20261207150000", "7")); err != nil {
		t.Fatal(err)
	}
	_ = conn.SetReadDeadline(time.Now().Add(200 * time.Millisecond))
	if _, err := conn.Read(make([]byte, 16)); err == nil || err == io.EOF {
		t.Fatal("ACK arrived before persist returned")
	}
	close(h.block)
	readACK(t, conn)
}

func TestPersistErrorSkipsACKAndAllowsResend(t *testing.T) {
	h := newHarness(t, 0)
	addr := h.addr(t)
	h.fail = true
	c1, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	msg := mllpHL7("MSGB", "SMPB", "GLU", "20261207160000", "8")
	if _, err := c1.Write(msg); err != nil {
		t.Fatal(err)
	}
	_ = c1.SetReadDeadline(time.Now().Add(300 * time.Millisecond))
	buf := make([]byte, 32)
	if n, err := c1.Read(buf); err == nil && n > 0 && buf[0] == framer.SB {
		t.Fatal("ACK sent although persist failed")
	}
	_ = c1.Close()
	h.fail = false
	c2, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer c2.Close()
	if _, err := c2.Write(msg); err != nil {
		t.Fatal(err)
	}
	readACK(t, c2)
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(h.queued) != 1 {
		t.Fatalf("queued %d", len(h.queued))
	}
}

func TestQuietSessionStaysConnected(t *testing.T) {
	h := newHarness(t, 0)
	addr := h.addr(t)
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	time.Sleep(400 * time.Millisecond)
	st := h.status(t)
	if st.Status != "connected" || st.LastError != "" {
		t.Fatalf("quiet session %+v", st)
	}
}

func TestIdleBackstopClosesEmptySession(t *testing.T) {
	h := newHarness(t, 1)
	addr := h.addr(t)
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		st := h.status(t)
		if st.Status == "listening" && st.Link == "disconnected" && st.LastError == "" && st.DisconnectedAt != "" {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("idle session not cleared: %+v", h.status(t))
}
