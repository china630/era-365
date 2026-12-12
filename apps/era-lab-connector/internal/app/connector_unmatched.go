package app

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/configcache"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/ordermatch"
	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/unmatched"
)

type UnmatchedSummary struct {
	Open            int    `json:"open"`
	OpenHighlighted int    `json:"openHighlighted"`
	OldestOpenAt    string `json:"oldestOpenAt,omitempty"`
}

type UnmatchedArchivePage struct {
	Items []capture.UnmatchedRow `json:"items"`
	Total int                    `json:"total"`
}

func (s *ConnectorService) umRepo() *unmatched.Repo {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return nil
	}
	return unmatched.NewRepo(s.db.SQL())
}

func (s *ConnectorService) umPolicy() unmatched.Policy {
	if s.umPolicyStore == nil {
		s.umPolicyStore = unmatched.NewPolicyStore(s.dataRoot)
	}
	return s.umPolicyStore.Get()
}

func (s *ConnectorService) recordUnmatchedHold(meta capture.PacketMeta, outboxID, reason string) {
	repo := s.umRepo()
	if repo == nil {
		return
	}
	id := outboxID
	if id == "" {
		id = meta.ID
	}
	dev := meta.Listener
	if dev == "" {
		dev = meta.Device
	}
	rx, _ := time.Parse(time.RFC3339Nano, meta.ReceivedAt)
	_ = repo.Upsert(context.Background(), unmatched.UpsertInput{
		ID: id, PacketID: meta.ID, OutboxID: outboxID, Device: dev,
		ReceivedAt: rx, PidRaw: meta.PatientRaw, PidCurrent: meta.PatientIDCanon, Reason: reason,
	})
}

func (s *ConnectorService) recordControlJournal(meta capture.PacketMeta) {
	if !meta.IsControl() {
		return
	}
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	dev := meta.Listener
	if dev == "" {
		dev = meta.Device
	}
	kind := meta.Kind
	if kind == "" {
		kind = "control"
	}
	rx, _ := time.Parse(time.RFC3339Nano, meta.ReceivedAt)
	_ = unmatched.AppendDiagnosticJournal(context.Background(), s.db.SQL(), rx, dev, kind, kind, meta.ID)
}

func summaryFromUnmatchedPage(page capture.UnmatchedPage) UnmatchedSummary {
	sum := UnmatchedSummary{Open: len(page.Items)}
	var oldest time.Time
	for _, it := range page.Items {
		if it.Highlighted {
			sum.OpenHighlighted++
		}
		if it.ReceivedAt == "" {
			continue
		}
		t, err := time.Parse(time.RFC3339Nano, it.ReceivedAt)
		if err != nil {
			t, err = time.Parse(time.RFC3339, it.ReceivedAt)
			if err != nil {
				continue
			}
		}
		if oldest.IsZero() || t.Before(oldest) {
			oldest = t
		}
	}
	if !oldest.IsZero() {
		sum.OldestOpenAt = oldest.UTC().Format(time.RFC3339Nano)
	}
	return sum
}

func (s *ConnectorService) UnmatchedSummary() UnmatchedSummary {
	// Badge, footer Diqqət, and the open tab must count the same rows ListUnmatched returns,
	// including unknown_test capture lines that are not stored in unmatched_items.
	return summaryFromUnmatchedPage(s.ListUnmatched())
}

// UnmatchedPolicyJSON returns active local unmatched archive/retention policy (no secrets).
func (s *ConnectorService) UnmatchedPolicyJSON() json.RawMessage {
	p := s.umPolicy().Normalized()
	b, err := json.Marshal(p)
	if err != nil {
		return json.RawMessage(`{}`)
	}
	return b
}

func (s *ConnectorService) ListArchive(query string, autoOnly bool) UnmatchedArchivePage {
	repo := s.umRepo()
	if repo == nil {
		return UnmatchedArchivePage{}
	}
	items, err := repo.ListArchive(context.Background(), unmatched.ArchiveFilter{
		Query: query, AutoOnly: autoOnly, Limit: 200,
	})
	if err != nil {
		return UnmatchedArchivePage{}
	}
	pol := s.umPolicy()
	now := time.Now().UTC()
	rows := make([]capture.UnmatchedRow, 0, len(items))
	for _, it := range items {
		rows = append(rows, itemToRow(it, pol, now))
	}
	return UnmatchedArchivePage{Items: rows, Total: len(rows)}
}

func (s *ConnectorService) ListDiagnosticJournalJSON() json.RawMessage {
	return s.listDiagnosticJournalPayload()
}

func itemToRow(it unmatched.Item, pol unmatched.Policy, now time.Time) capture.UnmatchedRow {
	pid := it.PidCurrent
	if pid == "" {
		pid = it.PidRaw
	}
	if pid != "" {
		pid = patientid.DisplayP(pid)
	}
	pkt := it.PacketID
	if pkt == "" {
		pkt = it.OutboxID
	}
	return capture.UnmatchedRow{
		ItemID: it.ID, PacketID: pkt, ReceivedAt: it.ReceivedAt.Format(time.RFC3339Nano),
		Device: it.Device, Reason: it.Reason, PatientRaw: pid, PidCurrent: it.PidCurrent,
		Status: it.Status, CloseReason: it.CloseReason, AutoArchived: it.AutoArchived,
		DeliveredERA: it.DeliveredERA, Highlighted: it.Highlighted(now, pol),
		ItemKind: "store",
	}
}

// unmatchedFail hides driver text such as "sql: no rows in result set".
// The UI maps code not_found to az/ru/en.
func unmatchedFail(code string, err error) ActionResult {
	if err == nil {
		return ActionResult{OK: false, Code: code, Message: code}
	}
	if errors.Is(err, sql.ErrNoRows) || strings.Contains(strings.ToLower(err.Error()), "no rows") {
		return ActionResult{OK: false, Code: "not_found", Message: "not_found"}
	}
	msg := err.Error()
	if strings.Contains(strings.ToLower(msg), "sql:") {
		return ActionResult{OK: false, Code: code, Message: code}
	}
	return ActionResult{OK: false, Code: code, Message: msg}
}

func reasonFromPacket(meta capture.PacketMeta) string {
	if strings.EqualFold(meta.CRC, "crc_bad") {
		return "crc_bad"
	}
	if meta.IDReason != "" {
		return meta.IDReason
	}
	switch meta.IDStatus {
	case "absent":
		return "no_id"
	case "", "ok":
		return "held"
	default:
		return "bad_format"
	}
}

// ensureUnmatchedItem loads a store row or creates one from a packet or held
// outbox row already on disk. 0.4.7 listed those rows without inserting them.
func (s *ConnectorService) ensureUnmatchedItem(ref string) (unmatched.Item, error) {
	repo := s.umRepo()
	if repo == nil {
		return unmatched.Item{}, errors.New("store unavailable")
	}
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return unmatched.Item{}, sql.ErrNoRows
	}
	ctx := context.Background()
	if it, err := repo.Find(ctx, ref); err == nil {
		return it, nil
	} else if !errors.Is(err, sql.ErrNoRows) {
		return unmatched.Item{}, err
	}
	if meta, ok := s.packetByID(ref); ok {
		outboxID := ""
		if row, ok := s.outboxByRef(ref); ok {
			outboxID = row.ID
		}
		s.recordUnmatchedHold(meta, outboxID, reasonFromPacket(meta))
		id := outboxID
		if id == "" {
			id = meta.ID
		}
		return repo.Get(ctx, id)
	}
	if row, ok := s.outboxByRef(ref); ok {
		meta := metaFromOutbox(row, nil)
		s.recordUnmatchedHold(meta, row.ID, heldReason(row))
		return repo.Get(ctx, row.ID)
	}
	return unmatched.Item{}, sql.ErrNoRows
}

func (s *ConnectorService) packetByID(id string) (capture.PacketMeta, bool) {
	e := s.eng()
	if e == nil || id == "" {
		return capture.PacketMeta{}, false
	}
	return e.Packets().GetMeta(id)
}

func (s *ConnectorService) outboxByRef(ref string) (store.OutboxFull, bool) {
	if s.db == nil || strings.TrimSpace(ref) == "" {
		return store.OutboxFull{}, false
	}
	rows, err := s.db.ListOutbox(context.Background(), 500)
	if err != nil {
		return store.OutboxFull{}, false
	}
	for _, row := range rows {
		if row.ID == ref {
			return row, true
		}
		plain, err := s.db.DecryptOutboxPayload(row.PayloadCipher)
		if err != nil || len(plain) == 0 {
			continue
		}
		var pl map[string]any
		if json.Unmarshal(plain, &pl) != nil {
			continue
		}
		if pid, _ := pl["packetId"].(string); strings.TrimSpace(pid) == ref {
			return row, true
		}
	}
	return store.OutboxFull{}, false
}

func heldReason(row store.OutboxFull) string {
	if strings.TrimSpace(row.ServerHeldReason) != "" {
		return row.ServerHeldReason
	}
	if strings.TrimSpace(row.LastError) != "" {
		return row.LastError
	}
	return "held"
}

func metaFromOutbox(row store.OutboxFull, pl map[string]any) capture.PacketMeta {
	pkt := row.ID
	dev := row.DeviceID
	if pl != nil {
		if p, _ := pl["packetId"].(string); strings.TrimSpace(p) != "" {
			pkt = strings.TrimSpace(p)
		}
		if d, _ := pl["device"].(string); strings.TrimSpace(d) != "" && dev == "" {
			dev = strings.TrimSpace(d)
		}
	}
	rx := row.CreatedAt
	if rx == "" {
		rx = time.Now().UTC().Format(time.RFC3339Nano)
	}
	return capture.PacketMeta{
		ID: pkt, Device: dev, Listener: dev,
		PatientRaw: row.PatientID, PatientIDCanon: row.PatientID,
		ReceivedAt: rx, IDStatus: "bad", IDReason: heldReason(row),
	}
}

func (s *ConnectorService) AssignID(itemID, rawPID string) ActionResult {
	repo := s.umRepo()
	if repo == nil {
		return ActionResult{OK: false, Code: "store", Message: "store"}
	}
	ctx := context.Background()
	it, err := s.ensureUnmatchedItem(itemID)
	if err != nil {
		return unmatchedFail("not_found", err)
	}
	if it.DeliveredERA {
		return ActionResult{OK: false, Code: "delivered", Message: "delivered"}
	}
	canon, st := patientid.Normalize(rawPID)
	if st != patientid.OK {
		return ActionResult{OK: false, Code: "bad_id", Message: string(st)}
	}
	old := it.PidCurrent
	if old == "" {
		old = it.PidRaw
	}
	if err := repo.SetPid(ctx, it.ID, reviewActor(s), old, canon); err != nil {
		return unmatchedFail("save_failed", err)
	}
	it.PidCurrent = canon
	res := s.finishUnmatchedSend(it, s.sendUnmatchedItem(it, canon))
	s.scheduleUnmatchedSync()
	return res
}

func (s *ConnectorService) Unbind(itemID string) ActionResult {
	repo := s.umRepo()
	if repo == nil {
		return ActionResult{OK: false, Code: "store", Message: "store"}
	}
	it, err := s.ensureUnmatchedItem(itemID)
	if err != nil {
		return unmatchedFail("not_found", err)
	}
	if err := repo.Unbind(context.Background(), it.ID, reviewActor(s)); err != nil {
		return unmatchedFail("unbind", err)
	}
	s.scheduleUnmatchedSync()
	return ActionResult{OK: true}
}

func (s *ConnectorService) CloseUnmatched(itemID, reason, comment string) ActionResult {
	if err := unmatched.ValidateClose(reason, comment); err != nil {
		return ActionResult{OK: false, Code: "invalid", Message: "invalid"}
	}
	repo := s.umRepo()
	if repo == nil {
		return ActionResult{OK: false, Code: "store", Message: "store"}
	}
	it, err := s.ensureUnmatchedItem(itemID)
	if err != nil {
		return unmatchedFail("not_found", err)
	}
	if err := repo.Close(context.Background(), it.ID, reviewActor(s), reason, strings.TrimSpace(comment)); err != nil {
		return unmatchedFail("close", err)
	}
	s.scheduleUnmatchedSync()
	return ActionResult{OK: true, Message: "closed"}
}

func (s *ConnectorService) RestoreUnmatched(itemID string) ActionResult {
	repo := s.umRepo()
	if repo == nil {
		return ActionResult{OK: false, Code: "store", Message: "store"}
	}
	it, err := s.ensureUnmatchedItem(itemID)
	if err != nil {
		return unmatchedFail("not_found", err)
	}
	if err := repo.Restore(context.Background(), it.ID, reviewActor(s)); err != nil {
		return unmatchedFail("restore", err)
	}
	s.scheduleUnmatchedSync()
	return ActionResult{OK: true, Message: "restored"}
}

func (s *ConnectorService) finishUnmatchedSend(it unmatched.Item, res ActionResult) ActionResult {
	if !res.OK || s.db == nil {
		return res
	}
	seen := map[string]bool{}
	for _, id := range []string{it.OutboxID, it.ID} {
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		_ = s.db.SettleHeldOutbox(context.Background(), id)
	}
	return res
}

func (s *ConnectorService) loadUnmatchedPayload(it unmatched.Item, packetID string) (capture.PacketMeta, []byte, []capture.ResultLine, bool) {
	if e := s.eng(); e != nil && packetID != "" {
		if meta, ok := e.Packets().GetMeta(packetID); ok {
			raw, err := e.Packets().ReadRaw(packetID)
			if err == nil {
				s.mu.RLock()
				rs, mapper := s.results, s.mapper
				s.mu.RUnlock()
				lines, have := []capture.ResultLine(nil), false
				if rs != nil {
					lines, have = rs.Get(packetID)
				}
				if !have && mapper != nil {
					lines = s.extractResults(meta, raw, capture.Encoding(meta.Encoding), mapper)
				}
				return meta, raw, lines, true
			}
		}
	}
	row, ok := s.outboxByRef(it.OutboxID)
	if !ok {
		row, ok = s.outboxByRef(it.ID)
	}
	if !ok {
		row, ok = s.outboxByRef(packetID)
	}
	if !ok || s.db == nil {
		return capture.PacketMeta{}, nil, nil, false
	}
	plain, err := s.db.DecryptOutboxPayload(row.PayloadCipher)
	if err != nil {
		return capture.PacketMeta{}, nil, nil, false
	}
	var pl map[string]any
	_ = json.Unmarshal(plain, &pl)
	return metaFromOutbox(row, pl), plain, nil, true
}

func (s *ConnectorService) sendUnmatchedItem(it unmatched.Item, canon string) ActionResult {
	packetID := it.PacketID
	if packetID == "" {
		packetID = it.OutboxID
	}
	if packetID == "" {
		packetID = it.ID
	}
	meta, raw, lines, ok := s.loadUnmatchedPayload(it, packetID)
	if !ok {
		return ActionResult{OK: false, Code: "not_found", Message: "not_found"}
	}
	meta.PatientIDCanon = canon
	meta.PatientRaw = patientid.DisplayP(canon)
	meta.IDStatus = "ok"
	meta.IDReason = "ok"
	if e := s.eng(); e != nil {
		if _, has := e.Packets().GetMeta(meta.ID); has {
			_ = e.Packets().UpdateMeta(meta)
		}
	}
	for i := range lines {
		lines[i].PatientID = canon
		lines[i].PatientRaw = meta.PatientRaw
	}

	deviceCodes := make([]string, 0, len(lines))
	for _, ln := range lines {
		if ln.RawCode != "" {
			deviceCodes = append(deviceCodes, ln.RawCode)
		}
	}
	candidates, err := s.fetchMatchCandidates(canon)
	if err != nil {
		return ActionResult{OK: false, Code: "orders", Message: err.Error()}
	}
	s.restoreListenerMeta(&meta)
	decision := ordermatch.MatchPatientID(canon, candidates, deviceCodes, s.codeMapForDevice(meta.Device))
	repo := s.umRepo()
	switch decision.Reason {
	case "ok":
		deviceID, _ := s.listenerSendForDevice(meta.Device)
		if s.sessionJWT() != "" {
			if resp, err := s.tryPostRawResults(meta, raw, lines, canon, decision.OrderID, deviceID); err == nil && resp != nil {
				code, msg := rawResultsToastCode(resp)
				if repo != nil {
					_ = repo.MarkDelivered(context.Background(), it.ID)
					_ = repo.MarkClosedSuccess(context.Background(), it.ID, reviewActor(s))
				}
				return ActionResult{OK: true, Code: code, Message: msg}
			}
		}
		s.enqueueRawResults(meta, raw, lines, decision.OrderID, canon, "")
		if repo != nil {
			_ = repo.MarkDelivered(context.Background(), it.ID)
			_ = repo.MarkClosedSuccess(context.Background(), it.ID, reviewActor(s))
		}
		return ActionResult{OK: true, Code: "sent", Message: "sent"}
	case "no_patient_orders":
		if repo != nil {
			_ = repo.SetPid(context.Background(), it.ID, reviewActor(s), it.PidCurrent, canon)
		}
		return ActionResult{OK: false, Code: "no_patient_orders", Message: decision.Reason}
	default:
		deviceID, _ := s.listenerSendForDevice(meta.Device)
		if s.sessionJWT() != "" {
			if resp, err := s.tryPostRawResults(meta, raw, lines, canon, "", deviceID); err == nil && resp != nil {
				code, msg := rawResultsToastCode(resp)
				if repo != nil {
					_ = repo.MarkClosedSuccess(context.Background(), it.ID, reviewActor(s))
				}
				return ActionResult{OK: true, Code: code, Message: msg}
			}
		}
		if repo != nil {
			_ = repo.MarkClosedSuccess(context.Background(), it.ID, reviewActor(s))
		}
		return ActionResult{OK: true, Code: "stored", Message: "stored"}
	}
}

func (s *ConnectorService) tryPostDeviceResults(
	meta capture.PacketMeta,
	raw []byte,
	lines []capture.ResultLine,
	canon, labOrderID, deviceID string,
) (*eraapi.DeviceResultsResponse, error) {
	tok := s.sessionJWT()
	if tok == "" {
		return nil, errors.New("no staff session")
	}
	if deviceID == "" {
		deviceID, _ = s.listenerSendForDevice(meta.Device)
	}
	if deviceID == "" {
		return nil, errors.New("device not bound")
	}
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	rawSHA := sha256Hex(raw)
	payloadLines := make([]map[string]any, 0, len(lines))
	idemLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		row := map[string]any{
			"deviceCode": ln.RawCode,
			"value":      ln.Value,
		}
		if ln.ERACode != "" {
			row["analyteCode"] = ln.ERACode
		}
		if ln.Units != "" {
			row["unit"] = ln.Units
		}
		if ln.DeviceValue != "" && ln.DeviceValue != ln.Value {
			row["unitConverted"] = true
		}
		if ln.Flag != "" {
			row["flag"] = ln.Flag
		}
		if ln.FlagSource == "device" && ln.Flag != "" && ln.Flag != "NORMAL" {
			row["deviceFlags"] = []string{ln.Flag}
		}
		if refMin, refMax := capture.RefBoundsFromText(ln.NormText); refMin != "" || refMax != "" {
			if refMin != "" {
				row["refMin"] = refMin
			}
			if refMax != "" {
				row["refMax"] = refMax
			}
		}
		payloadLines = append(payloadLines, row)
		idemLines = append(idemLines, map[string]any{
			"code":  ln.ERACode,
			"value": ln.Value,
		})
	}
	key := outbox.ResultIdempotencyKey(connID, deviceID, rawSHA, labOrderID, outbox.SortedCodeValues(idemLines))
	body := map[string]any{
		"idempotencyKey": key,
		"deviceId":       deviceID,
		"kind":           "patient",
		"receivedAt":     time.Now().UTC().Format(time.RFC3339),
		"patientRefCode": patientid.DisplayP(canon),
		"lines":          payloadLines,
		"rules":          []any{},
		"deviceAlarms":   []any{},
		"raw": map[string]any{
			"sha256": rawSHA,
		},
	}
	if labOrderID != "" {
		body["labOrderId"] = labOrderID
		body["match"] = map[string]any{
			"labOrderId": labOrderID,
			"method":     "MANUAL",
		}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	return client.PostDeviceResults(ctx, body)
}

func rawResultsToastCode(resp *eraapi.RawResultsResponse) (code, message string) {
	if resp == nil {
		return "sent", "sent"
	}
	if resp.Accepted > 0 {
		return "sent", "sent"
	}
	if resp.Duplicates > 0 {
		return "duplicate", "duplicate"
	}
	return "stored", "stored"
}

func deviceResultsToastCode(resp *eraapi.DeviceResultsResponse) (code, message string) {
	if len(resp.AppliedCodes) > 0 {
		return "sent", "sent"
	}
	if len(resp.StoredCodes) > 0 || len(resp.UnrecognizedCodes) > 0 {
		return "stored", "stored"
	}
	return "sent", "sent"
}

func (s *ConnectorService) scheduleUnmatchedSync() {
	go s.syncUnmatchedToERA()
}

func (s *ConnectorService) syncUnmatchedToERA() {
	if s.IsOffline() {
		return
	}
	tok := s.sessionJWT()
	if tok == "" {
		return
	}
	repo := s.umRepo()
	if repo == nil {
		return
	}
	open, _ := repo.ListByStatus(context.Background(), unmatched.StatusOpen, 50)
	arch, _ := repo.ListByStatus(context.Background(), unmatched.StatusArchived, 50)
	items := append(open, arch...)
	if len(items) == 0 {
		return
	}
	conn, err := s.secretsStore().LoadConnector()
	if err != nil {
		return
	}
	payload := eraapi.UnmatchedSyncPayload{ConnectorID: conn.ConnectorID}
	for _, it := range items {
		payload.Items = append(payload.Items, map[string]any{
			"externalId": it.ID, "deviceName": it.Device, "pidRaw": it.PidRaw,
			"pidCurrent": it.PidCurrent, "reason": it.Reason, "status": it.Status,
			"closeReason": it.CloseReason, "closeComment": it.CloseComment,
			"autoArchived": it.AutoArchived, "firstSeenAt": it.ReceivedAt.Format(time.RFC3339),
			"lastEventAt": it.LastActionAt.Format(time.RFC3339),
		})
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	_, err = client.SyncUnmatched(ctx, payload)
	if err != nil && !errors.Is(err, eraapi.ErrNotFound) {
		slogUnmatchedSync(err)
	}
}

func slogUnmatchedSync(err error) {
	_ = err
}

func (s *ConnectorService) refreshUnmatchedPolicyFromERA() {
	if s.IsOffline() {
		return
	}
	tok := s.sessionJWT()
	if tok == "" {
		return
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	raw, err := client.FetchUnmatchedPolicy(ctx)
	if err != nil {
		if errors.Is(err, eraapi.ErrNotFound) {
			if snap, e := configcache.Load(s.dataRoot); e == nil {
				_ = snap
				pol := unmatched.ParsePolicyFromConfig(snap.Raw)
				if s.umPolicyStore == nil {
					s.umPolicyStore = unmatched.NewPolicyStore(s.dataRoot)
				}
				_ = s.umPolicyStore.Save(pol)
			}
		}
		return
	}
	pol := unmatched.PolicyFromJSON(raw)
	if s.umPolicyStore == nil {
		s.umPolicyStore = unmatched.NewPolicyStore(s.dataRoot)
	}
	_ = s.umPolicyStore.Save(pol)
}

func (s *ConnectorService) runUnmatchedMaintenance() {
	repo := s.umRepo()
	if repo == nil {
		return
	}
	_, _ = repo.ArchiveMovedToBoard(context.Background(), movedToBoardReasons())
	pol := s.umPolicy()
	ctx := context.Background()
	hours := pol.AutoArchiveHours
	if hours <= 0 {
		hours = 72
	}
	cutoff := time.Now().UTC().Add(-time.Duration(hours) * time.Hour)
	_, _ = repo.AutoArchive(ctx, cutoff)
	retainDays := pol.LocalRetentionDays
	if retainDays <= 0 {
		retainDays = 30
	}
	retain := time.Now().UTC().Add(-time.Duration(retainDays) * 24 * time.Hour)
	_, _ = repo.PurgeRetention(ctx, retain)
	s.refreshUnmatchedPolicyFromERA()
}
