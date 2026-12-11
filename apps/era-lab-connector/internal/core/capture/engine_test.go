package capture_test

import (
	"bytes"
	"context"
	"crypto/rand"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"

	"era/lab-connector/internal/core/ack"
	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/store"
)

func TestEngineFinecareBareACKAndDup(t *testing.T) {
	dir := t.TempDir()
	key := make([]byte, 32)
	_, _ = rand.Read(key)
	cipher, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	cfg := capture.Config{Listeners: []capture.ListenerConfig{
		capture.ApplyDeviceDefaults(capture.ListenerConfig{
			Name: "finecare-tcp", Device: "finecare", Transport: "tcp-server",
			Addr: "127.0.0.1:19140", Allow: []string{"127.0.0.1"},
		}),
	}}
	eng, err := capture.NewEngine(cfg, filepath.Join(dir, "p"), filepath.Join(dir, "e"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if err := eng.Start(ctx); err != nil {
		t.Fatal(err)
	}
	time.Sleep(80 * time.Millisecond)

	raw := loadFix(t, "cap_4fa47ff6b98807d5.bin")
	conn, err := net.DialTimeout("tcp", "127.0.0.1:19140", time.Second)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = conn.Write(raw)
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	buf := make([]byte, 4096)
	n, err := conn.Read(buf)
	_ = conn.Close()
	if err != nil || n == 0 {
		t.Fatalf("expected bare ACK err=%v n=%d", err, n)
	}
	if buf[0] == framer.SB {
		t.Fatal("ACK should be bare (no MLLP)")
	}
	if string(ack.MythicACKResultOK()) == string(buf[:n]) {
		t.Fatal("unexpected mythic ack")
	}

	time.Sleep(50 * time.Millisecond)
	conn2, err := net.DialTimeout("tcp", "127.0.0.1:19140", time.Second)
	if err != nil {
		t.Fatal(err)
	}
	dup := loadFix(t, "cap_bdb759f81b304427.bin")
	_, _ = conn2.Write(dup)
	_ = conn2.SetReadDeadline(time.Now().Add(2 * time.Second))
	_, _ = conn2.Read(buf)
	_ = conn2.Close()
	time.Sleep(80 * time.Millisecond)

	pkts := eng.ListPackets()
	if len(pkts) < 2 {
		t.Fatalf("want 2 packets got %d", len(pkts))
	}
	var sawDup bool
	for _, p := range pkts {
		if p.Dup {
			sawDup = true
		}
	}
	if !sawDup {
		t.Fatal("expected dup flag on resend")
	}
	devs := eng.ListDevices()
	if len(devs) != 1 || devs[0].PacketCount < 1 {
		t.Fatalf("devices %+v", devs)
	}
	exportDir, err := eng.ExportAll()
	if err != nil {
		t.Fatal(err)
	}
	entries, _ := os.ReadDir(exportDir)
	if len(entries) < 4 {
		t.Fatalf("export sparse: %d", len(entries))
	}
	cancel()
	eng.Stop()
}

func TestEngineMythicTruncatedNoACK(t *testing.T) {
	dir := t.TempDir()
	key := make([]byte, 32)
	_, _ = rand.Read(key)
	cipher, _ := store.NewCipher(key)
	cfg := capture.Config{Listeners: []capture.ListenerConfig{
		capture.ApplyDeviceDefaults(capture.ListenerConfig{
			Name: "mythic-18-tcp", Device: "mythic", Transport: "tcp-server",
			Addr: "127.0.0.1:19141", Allow: []string{"127.0.0.1"}, IdleMs: 200,
		}),
	}}
	eng, err := capture.NewEngine(cfg, filepath.Join(dir, "p"), filepath.Join(dir, "e"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	_ = eng.Start(ctx)
	time.Sleep(50 * time.Millisecond)

	raw := loadFix(t, "cap_6aeeff61423af136.bin")
	conn, err := net.DialTimeout("tcp", "127.0.0.1:19141", time.Second)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = conn.Write(raw)
	_ = conn.Close() // peer close without END_RESULT
	time.Sleep(300 * time.Millisecond)

	pkts := eng.ListPackets()
	if len(pkts) != 1 {
		t.Fatalf("got %d", len(pkts))
	}
	if pkts[0].Complete || !pkts[0].Truncated || pkts[0].AckSent {
		t.Fatalf("%+v", pkts[0])
	}
	if pkts[0].PatientIDCanon != "002683" {
		t.Fatalf("id %s", pkts[0].PatientIDCanon)
	}
	cancel()
	eng.Stop()
}

func TestEngineMindrayWrapped(t *testing.T) {
	dir := t.TempDir()
	key := make([]byte, 32)
	_, _ = rand.Read(key)
	cipher, _ := store.NewCipher(key)
	cfg := capture.Config{Listeners: []capture.ListenerConfig{
		capture.ApplyDeviceDefaults(capture.ListenerConfig{
			Name: "mindray-hl7", Device: "mindray", Transport: "tcp-server",
			Addr: "127.0.0.1:19142", Allow: []string{"127.0.0.1"},
		}),
	}}
	eng, err := capture.NewEngine(cfg, filepath.Join(dir, "p"), filepath.Join(dir, "e"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	_ = eng.Start(ctx)
	time.Sleep(50 * time.Millisecond)

	payload := loadFix(t, "cap_94719f59c5eb8056.bin")
	wire := framer.Wrap(payload)
	conn, err := net.DialTimeout("tcp", "127.0.0.1:19142", time.Second)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = conn.Write(wire)
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	buf := make([]byte, 4096)
	n, err := conn.Read(buf)
	_ = conn.Close()
	if err != nil || n == 0 || buf[0] != framer.SB {
		t.Fatalf("wrapped ACK expected err=%v n=%d", err, n)
	}
	time.Sleep(80 * time.Millisecond)
	pkts := eng.ListPackets()
	if len(pkts) != 1 || !pkts[0].Wrapped || !pkts[0].AckSent {
		t.Fatalf("%+v", pkts)
	}
	meta, peek, err := eng.GetPacketDetail(pkts[0].ID)
	if err != nil {
		t.Fatal(err)
	}
	if meta.PatientIDCanon != "002684" {
		t.Fatalf("canon %s", meta.PatientIDCanon)
	}
	if peek.Protocol == "" {
		t.Fatal("empty peek")
	}
	cancel()
	eng.Stop()
}

func TestEngineFinecareMLLPAckAndResend(t *testing.T) {
	dir := t.TempDir()
	key := make([]byte, 32)
	_, _ = rand.Read(key)
	cipher, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	cfg := capture.Config{Listeners: []capture.ListenerConfig{
		capture.ApplyDeviceDefaults(capture.ListenerConfig{
			Name: "finecare-tcp", Device: "finecare", Transport: "tcp-server",
			Addr: "127.0.0.1:19143", Allow: []string{"127.0.0.1"},
		}),
	}}
	eng, err := capture.NewEngine(cfg, filepath.Join(dir, "p"), filepath.Join(dir, "e"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	var persisted int
	eng.SetOnResult(func(meta capture.PacketMeta, _ []byte) error {
		if meta.Dup || !meta.Complete {
			return nil
		}
		persisted++
		return nil
	})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if err := eng.Start(ctx); err != nil {
		t.Fatal(err)
	}
	defer eng.Stop()
	time.Sleep(80 * time.Millisecond)

	payload := []byte("MSH|^~\\&|QIAnalyzer|FS114||^^|20261207104658||ORU^R01^ORU_R01|1041|P|2.4||||0|CHN|Unicode\r" +
		"OBR|1|F20918308|1||||20261207104658\r" +
		"OBX|1|NM|PSA|PSA|1.9|ng/mL||||F|||20261207104658\r")
	wire := framer.Wrap(payload)
	ack1 := readTCPAck(t, "127.0.0.1:19143", wire)
	if ack1[0] != framer.SB || ack1[len(ack1)-2] != framer.EB || ack1[len(ack1)-1] != framer.CR {
		t.Fatalf("want MLLP ACK, got %x", ack1)
	}
	if !bytes.Contains(ack1, []byte("MSA|AA|1041")) || !bytes.Contains(ack1, []byte("|2.4||||0|CHN|Unicode")) {
		t.Fatalf("ACK body %q", ack1)
	}
	ack2 := readTCPAck(t, "127.0.0.1:19143", wire)
	if ack2[0] != framer.SB || !bytes.Contains(ack2, []byte("MSA|AA|1041")) {
		t.Fatalf("resend ACK %x", ack2)
	}
	time.Sleep(80 * time.Millisecond)
	pkts := eng.ListPackets()
	visible, acked := 0, 0
	for _, p := range pkts {
		if p.AckSent {
			acked++
		}
		if !p.Dup {
			visible++
		}
	}
	if visible != 1 || acked != 2 || persisted != 1 {
		t.Fatalf("visible=%d acked=%d persisted=%d packets=%d", visible, acked, persisted, len(pkts))
	}
}

func TestEngineFinecareBareOverride(t *testing.T) {
	dir := t.TempDir()
	key := make([]byte, 32)
	_, _ = rand.Read(key)
	cipher, _ := store.NewCipher(key)
	l := capture.ApplyDeviceDefaults(capture.ListenerConfig{
		Name: "finecare-tcp", Device: "finecare", Transport: "tcp-server",
		Addr: "127.0.0.1:19144", Allow: []string{"127.0.0.1"},
	})
	l.AckFraming = "bare"
	eng, err := capture.NewEngine(capture.Config{Listeners: []capture.ListenerConfig{l}}, filepath.Join(dir, "p"), filepath.Join(dir, "e"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if err := eng.Start(ctx); err != nil {
		t.Fatal(err)
	}
	defer eng.Stop()
	time.Sleep(50 * time.Millisecond)
	payload := []byte("MSH|^~\\&|QIAnalyzer|FS114||^^|20261207104658||ORU^R01|1044|P|2.4||||0|CHN|Unicode\rOBR|1|F20000099|2721\r")
	ack := readTCPAck(t, "127.0.0.1:19144", framer.Wrap(payload))
	if len(ack) == 0 || ack[0] == framer.SB {
		t.Fatalf("explicit bare must not wrap: %x", ack)
	}
}

func readTCPAck(t *testing.T, addr string, wire []byte) []byte {
	t.Helper()
	conn, err := net.DialTimeout("tcp", addr, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if _, err := conn.Write(wire); err != nil {
		t.Fatal(err)
	}
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	buf := make([]byte, 4096)
	n, err := conn.Read(buf)
	if err != nil || n == 0 {
		t.Fatalf("ack read err=%v n=%d", err, n)
	}
	return buf[:n]
}
