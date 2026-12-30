package app

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
)

const cacheKeyDeviceConnection = "deviceConnection"
const cacheKeyStaffIdentity = "staffIdentity"

type persistedConnection struct {
	OrgCode string `json:"orgCode"`
	BaseURL string `json:"baseURL"`
}

type persistedStaffIdentity struct {
	FullName    string   `json:"fullName"`
	Role        string   `json:"role"`
	Permissions []string `json:"permissions"`
}

func (s *Service) persistConnectionLocked() {
	if s.baseURL == "" {
		return
	}
	raw, err := json.Marshal(persistedConnection{OrgCode: s.orgCode, BaseURL: s.baseURL})
	if err != nil {
		return
	}
	_ = s.cache.Put(cacheKeyDeviceConnection, string(raw), s.now())
}

func (s *Service) persistConnection() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.persistConnectionLocked()
}

func (s *Service) loadPersistedConnection() {
	raw, _, ok, err := s.cache.Get(cacheKeyDeviceConnection)
	if err != nil || !ok {
		return
	}
	var conn persistedConnection
	if json.Unmarshal([]byte(raw), &conn) != nil || conn.BaseURL == "" {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.baseURL == "" {
		s.baseURL = strings.TrimRight(conn.BaseURL, "/")
		s.orgCode = strings.TrimSpace(conn.OrgCode)
	}
}

func (s *Service) persistStaffIdentityLocked(name, role string, permissions []string) {
	raw, err := json.Marshal(persistedStaffIdentity{
		FullName: name, Role: role, Permissions: append([]string(nil), permissions...),
	})
	if err != nil {
		return
	}
	_ = s.cache.Put(cacheKeyStaffIdentity, string(raw), s.now())
}

func (s *Service) loadCachedStaffIdentityLocked() {
	raw, _, ok, err := s.cache.Get(cacheKeyStaffIdentity)
	if err != nil || !ok {
		return
	}
	var id persistedStaffIdentity
	if json.Unmarshal([]byte(raw), &id) != nil {
		return
	}
	if id.FullName == "" {
		return
	}
	s.applyStaffSessionLocked(id.FullName, id.Role, id.Permissions)
}

func (s *Service) clearCachedStaffIdentity() {
	_ = s.cache.Put(cacheKeyStaffIdentity, "", s.now())
}

// bootstrapAfterOpen restores server connection and validates the staff session after process restart.
func (s *Service) bootstrapAfterOpen(ctx context.Context) {
	if ctx.Err() != nil {
		return
	}
	s.loadPersistedConnection()
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	active := dev.Token != "" && strings.EqualFold(dev.Status, "ACTIVE")
	staffTok := dev.StaffToken
	s.mu.Unlock()
	if base != "" && active {
		_ = s.Refresh(ctx)
	}
	if staffTok == "" {
		return
	}
	err := s.restoreStaffSession(ctx)
	if err == nil {
		return
	}
	if errors.Is(err, errStaffSessionTransient) {
		s.mu.Lock()
		s.loadCachedStaffIdentityLocked()
		s.mu.Unlock()
	}
}