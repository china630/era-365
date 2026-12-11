// Package cache stores the last policy and catalog snapshot in SQLite.
package cache

import (
	"database/sql"
	"errors"
	"time"

	_ "modernc.org/sqlite"
)

// Store is a small key/value cache.
type Store struct {
	db *sql.DB
}

// Open creates the cache schema.
func Open(path string) (*Store, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS cache (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL,
		updated_at TEXT NOT NULL
	)`); err != nil {
		_ = db.Close()
		return nil, err
	}
	return &Store{db: db}, nil
}

// Close closes the database.
func (s *Store) Close() error { return s.db.Close() }

// Put stores a JSON document.
func (s *Store) Put(key, value string, now time.Time) error {
	_, err := s.db.Exec(
		`INSERT INTO cache (key, value, updated_at) VALUES (?, ?, ?)
		 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
		key, value, now.UTC().Format(time.RFC3339Nano),
	)
	return err
}

// Get returns the document. ok is false when missing.
func (s *Store) Get(key string) (value, updatedAt string, ok bool, err error) {
	err = s.db.QueryRow(`SELECT value, updated_at FROM cache WHERE key = ?`, key).Scan(&value, &updatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, err
	}
	return value, updatedAt, true, nil
}
