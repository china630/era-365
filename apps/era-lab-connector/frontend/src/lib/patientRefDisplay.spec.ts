import { describe, expect, it } from 'vitest';
import { displayPatientRef, patientRefCells } from './patientRefDisplay';

describe('patientRefDisplay', () => {
  it('strips P- prefix for canon ids', () => {
    expect(displayPatientRef('P-002806')).toBe('002806');
    expect(displayPatientRef('002806')).toBe('002806');
  });

  it('keeps non-patient tokens', () => {
    expect(displayPatientRef('CREA-S')).toBe('CREA-S');
  });

  it('does not duplicate sample and patient', () => {
    expect(patientRefCells('002806', 'P-002806')).toEqual({ patientLabel: '002806' });
    expect(patientRefCells('SID-9', 'P-000111')).toEqual({ sampleKey: 'SID-9', patientLabel: '000111' });
  });
});