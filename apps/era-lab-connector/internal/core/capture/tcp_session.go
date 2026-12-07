package capture

import (
	"context"
	"errors"
	"io"
	"net"
	"strings"
	"time"

	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/transport"
)

type tcpPeer struct {
	conn net.Conn
}

func sleepCtx(ctx context.Context, d time.Duration) bool {
	if d < 0 {
		d = 0
	}
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-t.C:
		return true
	}
}

func nextBackoff(cur time.Duration) time.Duration {
	const maxBackoff = 15 * time.Second
	if cur <= 0 {
		return 500 * time.Millisecond
	}
	cur *= 2
	if cur > maxBackoff {
		return maxBackoff
	}
	return cur
}

// acceptClosed is true only when the listener itself is gone.
// A reset handshake ("forcibly closed") must not match: that error is one
// aborted connection and the listen socket is still valid.
func acceptClosed(err error) bool {
	if err == nil || errors.Is(err, net.ErrClosed) {
		return true
	}
	s := strings.ToLower(err.Error())
	return strings.Contains(s, "use of closed network connection")
}

func (e *Engine) runTCP(ctx context.Context, l ListenerConfig) {
	backoff := 500 * time.Millisecond
	for {
		if ctx.Err() != nil {
			return
		}
		ln, err := net.Listen("tcp", l.Addr)
		if err != nil {
			e.logger.Error("capture tcp listen failed", "name", l.Name, "addr", l.Addr, "err", err)
			e.setErr(l.Name, err.Error())
			if !sleepCtx(ctx, backoff) {
				return
			}
			backoff = nextBackoff(backoff)
			continue
		}
		backoff = 500 * time.Millisecond
		e.noteBound(l.Name, ln.Addr().String())
		e.setListening(l.Name)
		e.logger.Info("capture tcp listening", "name", l.Name, "addr", ln.Addr().String(), "framer", l.Framer, "ack", l.Ack)
		stop := make(chan struct{})
		go func() {
			select {
			case <-ctx.Done():
				_ = ln.Close()
				e.dropPeers(l.Name)
			case <-stop:
			}
		}()
		err = e.acceptTCP(ctx, l, ln)
		close(stop)
		_ = ln.Close()
		e.dropPeers(l.Name)
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			e.logger.Error("capture tcp accept stopped", "name", l.Name, "err", err)
			e.setErr(l.Name, err.Error())
		}
		if !sleepCtx(ctx, backoff) {
			return
		}
		backoff = nextBackoff(backoff)
	}
}

// acceptTCP keeps accepting until the listener is closed. A single Accept
// error is logged and the loop continues. Repeated failures re-bind with backoff.
func (e *Engine) acceptTCP(ctx context.Context, l ListenerConfig, ln net.Listener) error {
	streak := 0
	for {
		conn, err := ln.Accept()
		if err != nil {
			if ctx.Err() != nil || acceptClosed(err) {
				return nil
			}
			streak++
			e.logger.Warn("capture tcp accept error", "name", l.Name, "err", err, "streak", streak)
			if streak >= 8 {
				return err
			}
			if !sleepCtx(ctx, 100*time.Millisecond) {
				return nil
			}
			continue
		}
		streak = 0
		if !e.remoteAllowed(l, conn) {
			_ = conn.Close()
			continue
		}
		go e.takeConn(ctx, l, conn)
	}
}

func (e *Engine) remoteAllowed(l ListenerConfig, conn net.Conn) bool {
	remoteHost, _, _ := net.SplitHostPort(conn.RemoteAddr().String())
	if len(l.Allow) == 0 {
		return true
	}
	for _, ip := range l.Allow {
		if ip == remoteHost {
			return true
		}
	}
	e.logger.Warn("tcp rejected", "ip", remoteHost, "listener", l.Name)
	e.emitDeviceEvent(l.Name, "frame_rejected", "ip "+remoteHost)
	return false
}

func (e *Engine) runTCPClient(ctx context.Context, l ListenerConfig) {
	e.setListening(l.Name)
	e.logger.Info("capture tcp client", "name", l.Name, "addr", l.Addr)
	client := &transport.TCPClient{
		Addr:         l.Addr,
		ReconnectMin: 5 * time.Second,
		ReconnectMax: 60 * time.Second,
		OnConn: func(conn net.Conn) {
			if ctx.Err() != nil {
				return
			}
			_ = transport.EnableKeepAlive(conn)
			e.takeConn(ctx, l, conn)
		},
	}
	if err := client.Run(ctx); err != nil && ctx.Err() == nil {
		e.setErr(l.Name, err.Error())
	}
}

func (e *Engine) takeConn(ctx context.Context, l ListenerConfig, conn net.Conn) {
	remoteHost, _, _ := net.SplitHostPort(conn.RemoteAddr().String())
	if remoteHost == "" {
		remoteHost = conn.RemoteAddr().String()
	}
	_ = transport.EnableKeepAlive(conn)
	peer := &tcpPeer{conn: conn}
	e.displace(l.Name, remoteHost, peer)
	e.markConnected(l.Name, time.Now().UTC())
	e.readConn(ctx, l, conn)
	e.releasePeer(l.Name, remoteHost, peer)
}

func (e *Engine) displace(name, ip string, peer *tcpPeer) {
	e.peersMu.Lock()
	if e.peers == nil {
		e.peers = map[string]map[string]*tcpPeer{}
	}
	slot := e.peers[name]
	if slot == nil {
		slot = map[string]*tcpPeer{}
		e.peers[name] = slot
	}
	old := slot[ip]
	slot[ip] = peer
	e.peersMu.Unlock()
	if old != nil && old.conn != nil && old != peer {
		e.logger.Info("tcp displace stale session", "listener", name, "ip", ip)
		_ = old.conn.Close()
	}
}

func (e *Engine) dropPeers(name string) {
	e.peersMu.Lock()
	slot := e.peers[name]
	delete(e.peers, name)
	e.peersMu.Unlock()
	for _, p := range slot {
		if p != nil && p.conn != nil {
			_ = p.conn.Close()
		}
	}
}

func (e *Engine) releasePeer(name, ip string, peer *tcpPeer) {
	e.peersMu.Lock()
	slot := e.peers[name]
	current := false
	if slot != nil && slot[ip] == peer {
		delete(slot, ip)
		current = true
	}
	left := 0
	if slot != nil {
		left = len(slot)
	}
	e.peersMu.Unlock()
	if current && left == 0 {
		e.markDisconnected(name)
	}
}

func (e *Engine) noteBound(name, addr string) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if st, ok := e.statuses[name]; ok && addr != "" {
		st.Addr = addr
	}
}

func (e *Engine) markConnected(name string, at time.Time) {
	e.mu.Lock()
	defer e.mu.Unlock()
	st := e.statuses[name]
	if st == nil {
		return
	}
	switch st.Status {
	case "paused", "stopped", "disabled":
		return
	}
	st.Status = "connected"
	st.Link = "connected"
	st.ConnectedAt = at.UTC().Format(time.RFC3339Nano)
	st.DisconnectedAt = ""
	st.LastError = ""
}

func (e *Engine) markDisconnected(name string) {
	if !e.mu.TryLock() {
		return
	}
	defer e.mu.Unlock()
	st := e.statuses[name]
	if st == nil {
		return
	}
	switch st.Status {
	case "paused", "stopped", "disabled", "error":
		return
	}
	st.Status = "listening"
	st.Link = "disconnected"
	if st.DisconnectedAt == "" {
		st.DisconnectedAt = time.Now().UTC().Format(time.RFC3339Nano)
	}
	st.LastError = ""
}

func (e *Engine) startReconcile() {
	ctx := e.parentCtx
	if ctx == nil {
		return
	}
	e.reconcileOnce.Do(func() {
		go func() {
			t := time.NewTicker(10 * time.Second)
			defer t.Stop()
			for {
				select {
				case <-ctx.Done():
					return
				case <-t.C:
					e.reconcileLinks()
				}
			}
		}()
	})
}

// RestartEnabled stops and starts every enabled listener, including ones whose
// config did not change. Used when a listen socket is wedged.
func (e *Engine) RestartEnabled() []string {
	e.mu.Lock()
	var ls []ListenerConfig
	for _, l := range e.cfg.Listeners {
		if ListenerEnabled(l) {
			ls = append(ls, l)
		}
	}
	names := make([]string, 0, len(ls))
	for _, l := range ls {
		e.stopListenerLocked(l.Name)
		names = append(names, l.Name)
	}
	e.mu.Unlock()
	time.Sleep(150 * time.Millisecond)
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.parentCtx == nil {
		e.parentCtx = context.Background()
	}
	for _, l := range ls {
		e.startListenerLocked(l)
	}
	return names
}

// reconcileLinks corrects status if a session ended without a callback.
func (e *Engine) reconcileLinks() {
	e.peersMu.Lock()
	counts := map[string]int{}
	for name, slot := range e.peers {
		counts[name] = len(slot)
	}
	e.peersMu.Unlock()
	if !e.mu.TryLock() {
		return
	}
	defer e.mu.Unlock()
	now := time.Now().UTC().Format(time.RFC3339Nano)
	for name, st := range e.statuses {
		switch st.Status {
		case "paused", "stopped", "disabled", "error", "starting":
			continue
		}
		if counts[name] > 0 {
			if st.Status != "connected" {
				st.Status = "connected"
				st.Link = "connected"
				if st.ConnectedAt == "" {
					st.ConnectedAt = now
				}
				st.DisconnectedAt = ""
				st.LastError = ""
			}
			continue
		}
		if st.Status == "connected" {
			st.Status = "listening"
			st.Link = "disconnected"
			if st.DisconnectedAt == "" {
				st.DisconnectedAt = now
			}
			st.LastError = ""
		}
	}
}

func (e *Engine) readConn(ctx context.Context, l ListenerConfig, conn net.Conn) {
	defer func() {
		if r := recover(); r != nil {
			e.logger.Error("conn panic", "err", r, "listener", l.Name)
		}
		_ = conn.Close()
	}()

	remoteHost, remotePortStr, _ := net.SplitHostPort(conn.RemoteAddr().String())
	connID := store.NewID("conn")
	idle := time.Duration(l.IdleMs) * time.Millisecond
	if idle <= 0 {
		idle = 5 * time.Second
	}
	connIdle := time.Duration(l.ConnIdleSec) * time.Second

	var stream framer.Stream
	var protoLocked bool
	if l.Framer != "" && l.Framer != "autodetect" {
		stream = framer.NewStream(l.Framer, l.IdleMs, l.MaxFrameBytes)
		protoLocked = true
	}

	buf := make([]byte, 32768)
	var detectBuf []byte
	reads := 0
	frames := 0
	peerClosed := false
	closeReason := "idle"
	lastData := time.Now()
	e.logger.Info("conn open", "connId", connID, "listener", l.Name, "remote", remoteHost)

	for {
		select {
		case <-ctx.Done():
			closeReason = "ctx"
			goto done
		default:
		}
		wait := idle
		if connIdle > 0 {
			remain := connIdle - time.Since(lastData)
			if remain < wait {
				wait = remain
			}
		}
		if wait < 20*time.Millisecond {
			wait = 20 * time.Millisecond
		}
		_ = conn.SetReadDeadline(time.Now().Add(wait))
		n, err := conn.Read(buf)
		if n > 0 {
			reads++
			lastData = time.Now()
			chunk := append([]byte(nil), buf[:n]...)
			if !protoLocked {
				detectBuf = append(detectBuf, chunk...)
				if len(detectBuf) >= 8 || (err != nil && len(detectBuf) > 0) {
					p := framer.DetectProtocol(detectBuf)
					stream = framer.StreamForProtocol(p, l.IdleMs, l.MaxFrameBytes)
					protoLocked = true
					for _, fr := range stream.Feed(detectBuf) {
						frames++
						e.onFrame(l, remoteHost, remotePortStr, connID, reads, false, fr, conn)
					}
					detectBuf = nil
				}
			} else if stream != nil {
				for _, fr := range stream.Feed(chunk) {
					frames++
					e.onFrame(l, remoteHost, remotePortStr, connID, reads, false, fr, conn)
				}
			}
		}
		if err != nil {
			if ne, ok := err.(net.Error); ok && ne.Timeout() {
				buffered := len(detectBuf)
				if stream != nil {
					buffered = stream.Buffered()
				}
				// Protocols that delimit on silence may flush. MLLP must not:
				// a pause inside VT ... FS CR is still one message.
				if stream != nil && stream.Name() != "mllp" && buffered > 0 && time.Since(lastData) >= idle {
					for _, fr := range stream.Flush("idle") {
						frames++
						e.onFrame(l, remoteHost, remotePortStr, connID, reads, false, fr, conn)
					}
				}
				if connIdle > 0 && buffered == 0 && time.Since(lastData) >= connIdle {
					closeReason = "idle"
					goto done
				}
				if buffered > 0 && connIdle > 0 && time.Since(lastData) >= connIdle {
					e.logger.Info("holding partial frame", "listener", l.Name, "bytes", buffered)
				}
				continue
			}
			if errors.Is(err, io.EOF) {
				peerClosed = true
				closeReason = "eof"
			} else {
				closeReason = err.Error()
			}
			if stream != nil {
				for _, fr := range stream.Flush("eof") {
					frames++
					e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
				}
			} else if len(detectBuf) > 0 {
				p := framer.DetectProtocol(detectBuf)
				stream = framer.StreamForProtocol(p, l.IdleMs, l.MaxFrameBytes)
				for _, fr := range stream.Feed(detectBuf) {
					frames++
					e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
				}
				for _, fr := range stream.Flush("eof") {
					frames++
					e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
				}
			}
			goto done
		}
	}
done:
	e.logger.Info("conn close", "connId", connID, "listener", l.Name, "reads", reads, "frames", frames, "reason", closeReason, "peerClosed", peerClosed)
}
