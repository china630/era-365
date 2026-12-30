"use client";

import { ModalShell, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { useModalEscape } from "@/components/new-mode/use-modal-escape";

export type UnsentChoice = "send" | "skip" | "cancel";

type Props = {
  open: boolean;
  title: string;
  message: string;
  sendLabel: string;
  skipLabel: string;
  cancelLabel: string;
  onChoose: (choice: UnsentChoice) => void;
};

export default function UnsentChoiceModal({
  open,
  title,
  message,
  sendLabel,
  skipLabel,
  cancelLabel,
  onChoose,
}: Props) {
  useModalEscape(open, () => onChoose("cancel"));
  return (
    <ModalShell open={open} onClose={() => onChoose("cancel")} title={title} maxWidthClass="max-w-md">
      <p className="text-sm text-[#34495E]">{message}</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => onChoose("cancel")}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className="rounded-lg border border-[#D5DADF] bg-white px-4 py-2 text-sm font-semibold"
          onClick={() => onChoose("skip")}
        >
          {skipLabel}
        </button>
        <button
          type="button"
          className="rounded-lg bg-[#2980B9] px-4 py-2 text-sm font-semibold text-white"
          onClick={() => onChoose("send")}
        >
          {sendLabel}
        </button>
      </div>
    </ModalShell>
  );
}