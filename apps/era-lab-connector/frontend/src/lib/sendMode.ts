/** Server send policy normalization (v0.4.6 — no local override). */

export type SendModeCode = 'AUTO_SEND' | 'TECH_REVIEW' | 'CAPTURE_ONLY';
export type ServerPolicyMode = 'MANUAL' | 'AUTO';

export function normalizeSendMode(raw: string | undefined | null): SendModeCode {
  const m = String(raw || '').trim().toUpperCase();
  if (!m) return 'TECH_REVIEW';
  if (/AUTO|AUTO_SEND|AUTO_PUBLISH/.test(m)) return 'AUTO_SEND';
  if (/CAPTURE|RECEIVE_ONLY|YALNIZ/.test(m)) return 'CAPTURE_ONLY';
  if (/MANUAL|TECH_REVIEW/.test(m)) return 'TECH_REVIEW';
  return 'TECH_REVIEW';
}

export function serverPolicyMode(raw: string | undefined | null): ServerPolicyMode {
  return normalizeSendMode(raw) === 'AUTO_SEND' ? 'AUTO' : 'MANUAL';
}

export function effectiveSendMode(server: string | undefined | null): SendModeCode {
  return normalizeSendMode(server);
}

export type LisSendPolicyDevice = {
  lisDeviceId?: string;
  name?: string;
  mode?: ServerPolicyMode;
  source?: 'global' | 'device' | 'panel';
};

export type LisSendPolicySnapshot = {
  mode?: ServerPolicyMode;
  source?: 'global' | 'device' | 'panel';
  autoSendEnabled?: boolean;
  devices?: LisSendPolicyDevice[];
};

export function aggregateServerPolicyLabel(
  snap: LisSendPolicySnapshot | null | undefined,
): 'manual' | 'auto' | 'mixed' | 'unknown' {
  if (!snap) return 'unknown';
  const modes = new Set<ServerPolicyMode>();
  if (snap.mode) modes.add(snap.mode);
  for (const d of snap.devices || []) {
    if (d.mode) modes.add(d.mode);
  }
  if (!modes.size) return 'unknown';
  if (modes.size > 1) return 'mixed';
  return modes.has('AUTO') ? 'auto' : 'manual';
}