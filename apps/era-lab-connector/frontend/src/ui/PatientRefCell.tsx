import type { MsgKey } from '../i18n';
import { patientRefCells } from '../lib/patientRefDisplay';
import { Button } from './Button';

type Props = {
  tr: (k: MsgKey) => string;
  sampleKey?: string | null;
  patientRaw?: string | null;
  pidCurrent?: string | null;
  onFocusSample?: (sampleId: string) => void;
};

export function PatientRefCell({ tr, sampleKey, patientRaw, pidCurrent, onFocusSample }: Props) {
  const { sampleKey: sample, patientLabel } = patientRefCells(
    sampleKey,
    pidCurrent || patientRaw,
  );
  return (
    <div className="patient-ref-cell">
      {sample && onFocusSample ? (
        <Button type="button" size="sm" variant="ghost" className="patient-ref-cell__sample" onClick={() => onFocusSample(sample)}>
          {tr('incoming.notes.sampleId' as MsgKey)} {sample}
        </Button>
      ) : null}
      <span>{patientLabel}</span>
    </div>
  );
}