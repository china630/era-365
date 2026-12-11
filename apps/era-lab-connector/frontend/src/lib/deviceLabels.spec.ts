import { describe, expect, it } from 'vitest';
import { humanDeviceLabel, MINDRAY_BS_240_PRO_LABEL } from './deviceLabels';

describe('humanDeviceLabel', () => {
  it('labels the chemistry analyzer as Mindray BS-240Pro', () => {
    for (const raw of [
      'mindray',
      'mindray-hl7',
      'Mindray BS-240',
      'Mindray BS-240Pro',
      'Mindray BS-240Pro (biochemistry)',
      'BS240Pro',
    ]) {
      expect(humanDeviceLabel(raw)).toBe(MINDRAY_BS_240_PRO_LABEL);
    }
  });

  it('keeps the hematology family on its own label', () => {
    expect(humanDeviceLabel('Mindray BC-6000')).toBe('Mindray BC (HL7)');
    expect(humanDeviceLabel('Mindray BC (HL7)')).toBe('Mindray BC (HL7)');
  });

  it('leaves other analyzers unchanged', () => {
    expect(humanDeviceLabel('mythic-c2')).toBe('Mythic 18');
    expect(humanDeviceLabel('finecare')).toBe('Finecare FS-114');
    expect(humanDeviceLabel('')).toBe('—');
  });
});
