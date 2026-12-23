import { describe, expect, it } from 'vitest';
import az from '../i18n/az';
import { t, type MsgKey } from '../i18n';
import { formatLabDisplay } from './labValueDisplay';

const tr = (key: MsgKey) => t('az', key);

describe('formatLabDisplay', () => {
  it('keeps a qualitative microscopy range', () => {
    const out = formatLabDisplay(
      { valueRaw: '3-5', unitRaw: '/HPF', valueType: 'QUALITATIVE', code: 'U-WBC' },
      'az',
      tr,
    );
    expect(out.displayValue).toBe('3-5');
    expect(out.unit).toBe('/HPF');
    expect(out.warn).toBeUndefined();
    expect(`${out.displayValue} ${out.unit}`).toBe('3-5 /HPF');
  });

  it('localizes NONE without the field-of-view unit', () => {
    const out = formatLabDisplay(
      { valueRaw: 'NONE', unitRaw: 'g/s', valueType: 'QUALITATIVE', code: 'U-RBC-DYSM' },
      'az',
      tr,
    );
    expect(out.displayValue).toBe(az['glossary.NONE']);
    expect(out.unit).toBe('');
    expect(out.unitHint).toBeTruthy();
    expect(out.warn).toBeUndefined();
  });

  it('hides a numeric reference echo', () => {
    const out = formatLabDisplay(
      { valueRaw: '4.0-9.0', unitRaw: 'g/L', valueType: 'NUMERIC', refRaw: '4.0-9.0', code: 'WBC' },
      'az',
      tr,
    );
    expect(out.displayValue).toBe('—');
    expect(out.warn).toBeTruthy();
  });

  it('does not warn on an empty row that is still waiting', () => {
    const out = formatLabDisplay(
      { valueRaw: '', unitRaw: 'g/L', valueType: 'NUMERIC', code: 'WBC', suppressEmptyWarn: true },
      'az',
      tr,
    );
    expect(out.displayValue).toBe('—');
    expect(out.warn).toBeUndefined();
  });

  it('shows a plain numeric result with its unit', () => {
    const out = formatLabDisplay(
      { valueRaw: '135', unitRaw: 'g/L', valueType: 'NUMERIC', code: 'HGB' },
      'az',
      tr,
    );
    expect(out.displayValue).toBe('135.0');
    expect(out.unit).toBe('g/L');
    expect(out.warn).toBeUndefined();
  });

  it('rounds numeric display to one decimal when decimals is null', () => {
    const out = formatLabDisplay(
      { valueRaw: '57.868463', unitRaw: 'µmol/L', valueType: 'NUMERIC', code: 'CREA' },
      'az',
      tr,
    );
    expect(out.displayValue).toBe('57.9');
    expect(out.warn).toBeUndefined();
  });

  it('warns when device unit differs from catalog', () => {
    const out = formatLabDisplay(
      {
        valueRaw: '42',
        unitRaw: 'µmol/L',
        catalogUnit: '%',
        valueType: 'NUMERIC',
        code: 'HBA1C',
      },
      'en',
      (k) => (k === 'board.unitMismatch' ? 'UNIT!' : t('en', k)),
    );
    expect(out.displayValue).toBe('42.0');
    expect(out.warn).toBe('UNIT!');
  });
});
