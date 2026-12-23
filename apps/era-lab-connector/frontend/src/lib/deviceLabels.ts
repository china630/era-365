/** Human labels for listener/device driver codes (no raw mindray-hl7 in UI). */
export const MINDRAY_BS_240_PRO_LABEL = 'Mindray BS-240Pro';

/** Clinic board sentinel (`lab-device-display-name.ts`). */
export const MANUAL_LIS_DEVICE_SENTINEL = '__ERA_MANUAL_DEVICE__';

export function isManualDeviceDisplayName(raw: string | undefined | null): boolean {
  return String(raw || '').trim() === MANUAL_LIS_DEVICE_SENTINEL;
}

export function humanDeviceLabel(raw: string | undefined | null): string {
  const s = String(raw || '').trim();
  if (!s) return '—';
  if (isManualDeviceDisplayName(s)) return s;
  const key = s.toLowerCase();
  if (key.includes('mythic')) return 'Mythic 18';
  if (key.includes('finecare') || key.includes('fs-114')) return 'Finecare FS-114';
  // Hematology family stays distinct from the chemistry analyzer.
  if (key.includes('bc-6000') || key.includes('bc-6200') || key.includes('mindray bc')) {
    return 'Mindray BC (HL7)';
  }
  // Pilot listener ids (mindray, mindray-hl7) and any BS-240 / BS-240Pro spelling.
  if (
    key === 'mindray' ||
    key === 'mindray-hl7' ||
    key.includes('mindray-hl7') ||
    key.includes('bs-240') ||
    key.includes('bs240')
  ) {
    return MINDRAY_BS_240_PRO_LABEL;
  }
  return s;
}
