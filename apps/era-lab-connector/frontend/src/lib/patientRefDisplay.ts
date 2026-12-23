/** Six-digit display ID without the P- prefix (matches Lövhə list). */
export function displayPatientRef(raw: string | undefined | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const digits = s.replace(/\D/g, '');
  if (digits.length >= 4 && digits.length <= 12) {
    const canon = digits.slice(-6).padStart(6, '0');
    const bare = s.replace(/^P-?/i, '').trim();
    if (bare === canon || s.toUpperCase() === `P-${canon}`) {
      return canon;
    }
  }
  return s.replace(/^P-/i, '').trim() || s;
}

export type PatientRefCells = {
  sampleKey?: string;
  patientLabel: string;
};

/** Sample accession and patient id on separate lines; avoid «P-002806 002806». */
export function patientRefCells(sampleKey: string | undefined | null, patientRaw: string | undefined | null): PatientRefCells {
  const sample = String(sampleKey || '').trim();
  const patientLabel = displayPatientRef(patientRaw) || '—';
  const sampleNorm = displayPatientRef(sample);
  if (sample && sampleNorm !== patientLabel && sample !== patientLabel) {
    return { sampleKey: sample, patientLabel };
  }
  return { patientLabel };
}