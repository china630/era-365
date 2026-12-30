"use client";

import {
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { useTranslations } from "next-intl";

type Props = {
  open: boolean;
  operationLabel: string;
  busy?: boolean;
  onClose: () => void;
  onManagerPin: () => void;
  onSendToManager: () => void;
};

export default function ManagerApprovalChoiceModal({
  open,
  operationLabel,
  busy,
  onClose,
  onManagerPin,
  onSendToManager,
}: Props) {
  const t = useTranslations("newMode.approval");
  const tc = useTranslations("common");
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={t("choiceTitle", { operation: operationLabel })}
      maxWidthClass="max-w-sm"
    >
      <div className="flex flex-col gap-2">
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy}
          onClick={onManagerPin}
        >
          {t("managerPin")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy}
          onClick={onSendToManager}
        >
          {t("sendToManager")}
        </button>
        <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={onClose}>
          {tc("cancel")}
        </button>
      </div>
    </ModalShell>
  );
}