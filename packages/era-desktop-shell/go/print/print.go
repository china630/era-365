// Package print is the shared ESC/POS driver surface for ERA desktop apps.
// Milestone 2.0 ships drivers, a per-printer queue, and a test page.
// Document templates stay in the product app.
package print

import (
	"context"
	"errors"
	"io"
	"net"
	"sync"
	"time"
)

// ErrNotImplemented is the COM / Bluetooth stub result.
var ErrNotImplemented = errors.New("NOT_IMPLEMENTED")

// ErrUnknown means the link broke after bytes may have been sent. Do not auto-retry.
var ErrUnknown = errors.New("UNKNOWN")

// Status values of a queued job.
const (
	StatusQueued  = "QUEUED"
	StatusSending = "SENDING"
	StatusDone    = "DONE"
	StatusError   = "ERROR"
	StatusUnknown = "UNKNOWN"
)

// Job is one print submission.
type Job struct {
	ClientPrintJobID string
	Status           string
	Payload          []byte
	LastError        string
}

// Driver prints raw bytes and reports a status word.
type Driver interface {
	Print(ctx context.Context, payload []byte) error
	Status(ctx context.Context) (string, error)
}

// Spooler is the Windows print spooler RAW passthrough, or a test double.
type Spooler interface {
	List() ([]string, error)
	WriteRaw(printerName string, data []byte) error
}

// SpoolerDriver prints to one named spooler printer.
type SpoolerDriver struct {
	Spool  Spooler
	Name   string
	broken bool
}

func (d *SpoolerDriver) Print(ctx context.Context, payload []byte) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if d.broken {
		return ErrUnknown
	}
	return d.Spool.WriteRaw(d.Name, payload)
}

func (d *SpoolerDriver) Status(ctx context.Context) (string, error) {
	if d.broken {
		return "down", nil
	}
	return "ready", nil
}

// MarkBroken simulates a USB unplug after the job has started.
func (d *SpoolerDriver) MarkBroken() { d.broken = true }

// TCPDriver writes ESC/POS to host:port (default 9100).
type TCPDriver struct {
	Address string
	Dial    func(ctx context.Context, address string) (net.Conn, error)
}

func (d *TCPDriver) Print(ctx context.Context, payload []byte) error {
	dial := d.Dial
	if dial == nil {
		dial = func(ctx context.Context, address string) (net.Conn, error) {
			var nd net.Dialer
			return nd.DialContext(ctx, "tcp", address)
		}
	}
	conn, err := dial(ctx, d.Address)
	if err != nil {
		return err
	}
	defer conn.Close()
	n, err := conn.Write(payload)
	if err != nil {
		if n > 0 {
			return ErrUnknown
		}
		return err
	}
	if n != len(payload) {
		return ErrUnknown
	}
	return nil
}

func (d *TCPDriver) Status(ctx context.Context) (string, error) {
	dial := d.Dial
	if dial == nil {
		dial = func(ctx context.Context, address string) (net.Conn, error) {
			var nd net.Dialer
			return nd.DialContext(ctx, "tcp", address)
		}
	}
	conn, err := dial(ctx, d.Address)
	if err != nil {
		return "down", nil
	}
	_ = conn.Close()
	return "ready", nil
}

// StubDriver is COM or Bluetooth. Both return NOT_IMPLEMENTED.
type StubDriver struct {
	Kind string
}

func (d StubDriver) Print(context.Context, []byte) error { return ErrNotImplemented }
func (d StubDriver) Status(context.Context) (string, error) {
	return "unsupported", ErrNotImplemented
}

// FakeSpooler records RAW writes for tests.
type FakeSpooler struct {
	mu       sync.Mutex
	Printers []string
	Writes   map[string][][]byte
	FailWith error
}

func (f *FakeSpooler) List() ([]string, error) {
	return append([]string(nil), f.Printers...), nil
}

func (f *FakeSpooler) WriteRaw(name string, data []byte) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.FailWith != nil {
		return f.FailWith
	}
	if f.Writes == nil {
		f.Writes = map[string][][]byte{}
	}
	cp := append([]byte(nil), data...)
	f.Writes[name] = append(f.Writes[name], cp)
	return nil
}

// Queue is one printer's job list. It is safe for one goroutine in tests;
// Submit is serialized by mu.
type Queue struct {
	mu    sync.Mutex
	jobs  map[string]*Job
	order []string
}

// NewQueue returns an empty queue.
func NewQueue() *Queue {
	return &Queue{jobs: map[string]*Job{}}
}

// Submit prints unless this clientPrintJobId is already SENDING or DONE.
func (q *Queue) Submit(ctx context.Context, id string, payload []byte, drv Driver) (Job, error) {
	q.mu.Lock()
	defer q.mu.Unlock()
	if id == "" {
		return Job{}, errors.New("clientPrintJobId required")
	}
	if existing, ok := q.jobs[id]; ok && (existing.Status == StatusSending || existing.Status == StatusDone) {
		return *existing, nil
	}
	job := &Job{ClientPrintJobID: id, Status: StatusSending, Payload: append([]byte(nil), payload...)}
	q.jobs[id] = job
	q.order = append(q.order, id)
	err := drv.Print(ctx, payload)
	if err == nil {
		job.Status = StatusDone
		return *job, nil
	}
	if errors.Is(err, ErrUnknown) {
		job.Status = StatusUnknown
		job.LastError = err.Error()
		return *job, err
	}
	job.Status = StatusError
	job.LastError = err.Error()
	return *job, err
}

// Get returns a copy of the job.
func (q *Queue) Get(id string) (Job, bool) {
	q.mu.Lock()
	defer q.mu.Unlock()
	job, ok := q.jobs[id]
	if !ok {
		return Job{}, false
	}
	return *job, true
}

// List returns jobs in submit order.
func (q *Queue) List() []Job {
	q.mu.Lock()
	defer q.mu.Unlock()
	out := make([]Job, 0, len(q.order))
	seen := map[string]bool{}
	for _, id := range q.order {
		if seen[id] {
			continue
		}
		seen[id] = true
		if job, ok := q.jobs[id]; ok {
			out = append(out, *job)
		}
	}
	return out
}

// Retry reprints an ERROR job. UNKNOWN stays manual: the caller must submit a new id.
func (q *Queue) Retry(ctx context.Context, id string, drv Driver) (Job, error) {
	q.mu.Lock()
	job, ok := q.jobs[id]
	if !ok {
		q.mu.Unlock()
		return Job{}, errors.New("print job not found")
	}
	if job.Status == StatusUnknown {
		cp := *job
		q.mu.Unlock()
		return cp, ErrUnknown
	}
	if job.Status == StatusDone || job.Status == StatusSending {
		cp := *job
		q.mu.Unlock()
		return cp, nil
	}
	payload := append([]byte(nil), job.Payload...)
	q.mu.Unlock()
	return q.Submit(ctx, id, payload, drv)
}

// Hub keeps one queue per printer id.
type Hub struct {
	mu     sync.Mutex
	queues map[string]*Queue
}

// NewHub returns an empty printer hub.
func NewHub() *Hub {
	return &Hub{queues: map[string]*Queue{}}
}

// Queue returns the queue for one printer, creating it on first use.
func (h *Hub) Queue(printerID string) *Queue {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.queues == nil {
		h.queues = map[string]*Queue{}
	}
	q, ok := h.queues[printerID]
	if !ok {
		q = NewQueue()
		h.queues[printerID] = q
	}
	return q
}

// ListenTCP starts a one-shot listener and returns the address plus a channel of the first payload.
func ListenTCP() (addr string, got <-chan []byte, stop func(), err error) {
	return ListenTCPN(1)
}

// ListenTCPN accepts up to n payloads on 127.0.0.1:0.
func ListenTCPN(n int) (addr string, got <-chan []byte, stop func(), err error) {
	if n < 1 {
		n = 1
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", nil, nil, err
	}
	ch := make(chan []byte, n)
	go func() {
		defer close(ch)
		deadline := time.Now().Add(8 * time.Second)
		for i := 0; i < n; i++ {
			_ = ln.(*net.TCPListener).SetDeadline(deadline)
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			buf, _ := io.ReadAll(conn)
			_ = conn.Close()
			ch <- buf
		}
	}()
	return ln.Addr().String(), ch, func() { _ = ln.Close() }, nil
}
