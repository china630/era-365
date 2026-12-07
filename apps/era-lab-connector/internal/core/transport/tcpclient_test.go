package transport_test

import (
	"context"
	"net"
	"sync/atomic"
	"testing"
	"time"

	"era/lab-connector/internal/core/transport"
)

func TestTCPClientReconnectsForever(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	var accepts atomic.Int32
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			n := accepts.Add(1)
			_ = conn.Close()
			if n >= 3 {
				cancel()
			}
		}
	}()
	client := &transport.TCPClient{
		Addr:         ln.Addr().String(),
		ReconnectMin: 15 * time.Millisecond,
		ReconnectMax: 40 * time.Millisecond,
		OnConn: func(conn net.Conn) {
			buf := make([]byte, 1)
			_ = conn.SetReadDeadline(time.Now().Add(200 * time.Millisecond))
			_, _ = conn.Read(buf)
		},
	}
	done := make(chan error, 1)
	go func() { done <- client.Run(ctx) }()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		cancel()
		t.Fatal("client did not keep dialing")
	}
	if accepts.Load() < 3 {
		t.Fatalf("accepts %d", accepts.Load())
	}
}

func TestEnableKeepAlive(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	got := make(chan net.Conn, 1)
	go func() {
		c, err := ln.Accept()
		if err == nil {
			got <- c
		}
	}()
	conn, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if err := transport.EnableKeepAlive(conn); err != nil {
		t.Fatal(err)
	}
	select {
	case c := <-got:
		_ = c.Close()
	case <-time.After(time.Second):
		t.Fatal("accept")
	}
}
