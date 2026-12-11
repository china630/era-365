// Package outbox is a SQLite queue of mutations keyed by clientOpId.
package outbox

import (
	"database/sql"
	"errors"
	"time"

	_ "modernc.org/sqlite"
)

// timeLayout keeps a fixed fractional width so text order matches time order.
const timeLayout = "2006-01-02T15:04:05.000000000Z"

func formatTime(t time.Time) string {
	return t.UTC().Format(timeLayout)
}

// Status values for a queued mutation.
const (
	StatusQueued = "QUEUED"
	StatusDone   = "DONE"
	StatusError  = "ERROR"
)

// Item is one queued mutation.
type Item struct {
	ClientOpID string
	Kind       string
	Payload    string
	Status     string
	Attempts   int
	LastError  string
	CreatedAt  time.Time
}

// Queue persists items in SQLite.
type Queue struct {
	db *sql.DB
}

// Open creates the queue schema.
func Open(path string) (*Queue, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS outbox (
		client_op_id TEXT PRIMARY KEY,
		kind TEXT NOT NULL,
		payload TEXT NOT NULL,
		status TEXT NOT NULL,
		attempts INTEGER NOT NULL,
		last_error TEXT NOT NULL DEFAULT '',
		created_at TEXT NOT NULL,
		next_attempt_at TEXT NOT NULL
	)`)
	if err != nil {
		_ = db.Close()
		return nil, err
	}
	return &Queue{db: db}, nil
}

// Close closes the database.
func (q *Queue) Close() error { return q.db.Close() }

// Enqueue inserts a new op. A repeated clientOpId returns the existing row.
func (q *Queue) Enqueue(clientOpID, kind, payload string, now time.Time) (Item, error) {
	if clientOpID == "" {
		return Item{}, errors.New("clientOpId required")
	}
	_, err := q.db.Exec(
		`INSERT INTO outbox (client_op_id, kind, payload, status, attempts, created_at, next_attempt_at)
		 VALUES (?, ?, ?, ?, 0, ?, ?)`,
		clientOpID, kind, payload, StatusQueued, formatTime(now), formatTime(now),
	)
	if err != nil {
		existing, loadErr := q.Get(clientOpID)
		if loadErr == nil {
			return existing, nil
		}
		return Item{}, err
	}
	return q.Get(clientOpID)
}

// Get loads one item.
func (q *Queue) Get(clientOpID string) (Item, error) {
	var it Item
	var created string
	err := q.db.QueryRow(
		`SELECT client_op_id, kind, payload, status, attempts, last_error, created_at FROM outbox WHERE client_op_id = ?`,
		clientOpID,
	).Scan(&it.ClientOpID, &it.Kind, &it.Payload, &it.Status, &it.Attempts, &it.LastError, &created)
	if err != nil {
		return Item{}, err
	}
	it.CreatedAt, _ = time.Parse(timeLayout, created)
	return it, nil
}

// Pending returns queued and error rows in creation order.
func (q *Queue) Pending(now time.Time) ([]Item, error) {
	rows, err := q.db.Query(
		`SELECT client_op_id, kind, payload, status, attempts, last_error, created_at
		 FROM outbox
		 WHERE status IN (?, ?) AND next_attempt_at <= ?
		 ORDER BY created_at ASC`,
		StatusQueued, StatusError, formatTime(now),
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Item
	for rows.Next() {
		var it Item
		var created string
		if err := rows.Scan(&it.ClientOpID, &it.Kind, &it.Payload, &it.Status, &it.Attempts, &it.LastError, &created); err != nil {
			return nil, err
		}
		it.CreatedAt, _ = time.Parse(timeLayout, created)
		out = append(out, it)
	}
	return out, rows.Err()
}

// MarkDone completes an item.
func (q *Queue) MarkDone(clientOpID string) error {
	_, err := q.db.Exec(`UPDATE outbox SET status = ? WHERE client_op_id = ?`, StatusDone, clientOpID)
	return err
}

// MarkRetry records a failure and pushes next_attempt_at by attempts seconds (cap 60).
func (q *Queue) MarkRetry(clientOpID, lastError string, now time.Time) error {
	it, err := q.Get(clientOpID)
	if err != nil {
		return err
	}
	attempts := it.Attempts + 1
	delay := attempts
	if delay > 60 {
		delay = 60
	}
	next := now.Add(time.Duration(delay) * time.Second)
	_, err = q.db.Exec(
		`UPDATE outbox SET status = ?, attempts = ?, last_error = ?, next_attempt_at = ? WHERE client_op_id = ?`,
		StatusError, attempts, lastError, formatTime(next), clientOpID,
	)
	return err
}

// RetryAll makes every ERROR row eligible immediately.
func (q *Queue) RetryAll(now time.Time) error {
	_, err := q.db.Exec(
		`UPDATE outbox SET status = ?, next_attempt_at = ? WHERE status = ?`,
		StatusQueued, formatTime(now), StatusError,
	)
	return err
}

// CountPending is the status-bar queue depth.
func (q *Queue) CountPending() (int, error) {
	var n int
	err := q.db.QueryRow(
		`SELECT COUNT(*) FROM outbox WHERE status IN (?, ?)`,
		StatusQueued, StatusError,
	).Scan(&n)
	return n, err
}
