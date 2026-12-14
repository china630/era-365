import type { MsgKey } from "../i18n";
import { Button } from "./Button";

type Props = {
  sampleId: string | null;
  tr: (k: MsgKey) => string;
  onOpenCard: () => void;
  onClear: () => void;
};

export function SampleFocusBar({ sampleId, tr, onOpenCard, onClear }: Props) {
  if (!sampleId) return null;
  return (
    <div className="row" role="status">
      <Button type="button" size="sm" variant="primary" onClick={onOpenCard}>
        {tr("sample.cardTitle")} {sampleId}
      </Button>
      <Button type="button" size="sm" onClick={onClear}>
        {tr("sample.clear")}
      </Button>
    </div>
  );
}
