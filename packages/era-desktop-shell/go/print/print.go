// Package print is the shared ESC/POS driver surface for ERA desktop apps.
// Milestone 2.0 ships drivers, a per-printer queue, and a test page.
// Document templates stay in the product app.
package print

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"strings"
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
	_, err = conn.Write(payload)
	return err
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

// Encode maps text for a code page. Non-ASCII runes on a page other than UTF-8
// become a bitmap-fallback marker. The pilot printer page is TODO(verify).
func Encode(text, page string) []byte {
	if strings.EqualFold(page, "UTF-8") || page == "" {
		return []byte(text)
	}
	var out []byte
	for _, r := range text {
		if r < 128 {
			out = append(out, byte(r))
			continue
		}
		out = append(out, []byte(fmt.Sprintf("\x1DBITMAP:%U;", r))...)
	}
	return out
}

// TestPage is a short ESC/POS page used by the printer settings dialog.
func TestPage(widthMm int, codePage string) []byte {
	if widthMm != 58 && widthMm != 80 {
		widthMm = 80
	}
	body := Encode(fmt.Sprintf("ERA TEST %dmm əğıöüşç", widthMm), codePage)
	out := []byte{0x1B, '@'}
	out = append(out, body...)
	out = append(out, '\n', 0x1D, 'V', 0x00)
	return out
}

// ListenTCP starts a one-shot listener and returns the address plus a channel of the first payload.
func ListenTCP() (addr string, got <-chan []byte, stop func(), err error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", nil, nil, err
	}
	ch := make(chan []byte, 1)
	go func() {
		_ = ln.(*net.TCPListener).SetDeadline(time.Now().Add(5 * time.Second))
		conn, err := ln.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		buf, _ := io.ReadAll(conn)
		ch <- buf
	}()
	return ln.Addr().String(), ch, func() { _ = ln.Close() }, nil
}
