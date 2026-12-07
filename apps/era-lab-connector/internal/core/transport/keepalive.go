package transport

import (
	"net"
	"time"
)

// KeepAliveIdle is how long a session sits without traffic before the kernel
// sends the first keepalive probe. A Finecare/Mindray sleep drops the link
// without FIN/RST; probes fail and the next read returns an error.
const (
	KeepAliveIdle     = 15 * time.Second
	KeepAliveInterval = 5 * time.Second
	KeepAliveCount    = 3
)

// EnableKeepAlive turns on TCP keepalive so a silently dropped analyzer
// session is aborted in about half a minute. A quiet but living session
// answers the probes and stays open.
func EnableKeepAlive(conn net.Conn) error {
	tcp, ok := conn.(*net.TCPConn)
	if !ok {
		return nil
	}
	return tcp.SetKeepAliveConfig(net.KeepAliveConfig{
		Enable:   true,
		Idle:     KeepAliveIdle,
		Interval: KeepAliveInterval,
		Count:    KeepAliveCount,
	})
}
