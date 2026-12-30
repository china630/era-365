"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import {
  ModalFooter,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

type OutletPublic = {
  id: string;
  publicSlug: string | null;
};

type Props = {
  open: boolean;
  onClose: () => void;
  outletId: string | null;
};

export default function NewModePublicMenuModal({ open, onClose, outletId }: Props) {
  const t = useTranslations("newMode.publicMenu");
  const [outlet, setOutlet] = useState<OutletPublic | null>(null);
  const [loading, setLoading] = useState(false);
  const [slugDraft, setSlugDraft] = useState("");
  const [confirmChange, setConfirmChange] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const publicUrl =
    outlet?.publicSlug && typeof window !== "undefined"
      ? `${window.location.origin}/m/${outlet.publicSlug}`
      : "";

  const load = useCallback(async () => {
    if (!outletId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/outlets/${outletId}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        showApiError(data, t("loadFailed"));
        return;
      }
      setOutlet({ id: data.id, publicSlug: data.publicSlug ?? null });
      setSlugDraft((data.publicSlug as string | null) ?? "");
    } finally {
      setLoading(false);
    }
  }, [outletId, t]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  useEffect(() => {
    if (!publicUrl) {
      setQrDataUrl(null);
      return;
    }
    void QRCode.toDataURL(publicUrl, { margin: 1, width: 220 }).then(setQrDataUrl).catch(() => setQrDataUrl(null));
  }, [publicUrl]);

  async function saveSlug() {
    if (!outlet) return;
    const next = slugDraft.trim().toLowerCase();
    if (outlet.publicSlug && outlet.publicSlug !== next && !confirmChange) {
      setConfirmChange(true);
      return;
    }
    if (!next || next.length < 2) {
      showApiError({ error: t("slugInvalid") });
      return;
    }
    const res = await fetch(`/api/outlets/${outlet.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicSlug: next }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, t("saveFailed"));
      return;
    }
    showSuccess(t("saveOk"));
    setConfirmChange(false);
    await load();
  }

  async function copyLink() {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      showSuccess(t("copied"));
    } catch {
      showApiError({ error: t("copyFailed") });
    }
  }

  return (
    <ModalShell open={open} onClose={onClose} title={t("title")}>
      {loading ? <p className="text-sm text-[#7F8C8D]">{t("loading")}</p> : null}
      {!loading && outlet ? (
        <div className="flex flex-col gap-4">
          {publicUrl ? (
            <>
              <p className="break-all text-sm font-medium text-[#2980B9]">
                <a href={publicUrl} target="_blank" rel="noreferrer">
                  {publicUrl}
                </a>
              </p>
              <RequestButtons>
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void copyLink()}>
                  {t("copyLink")}
                </button>
              </RequestButtons>
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={t("qrAlt")} className="mx-auto h-[220px] w-[220px] rounded border border-[#EBEDF0]" />
              ) : null}
            </>
          ) : (
            <p className="text-sm text-[#7F8C8D]">{t("noSlug")}</p>
          )}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase text-[#7F8C8D]">{t("slugLabel")}</label>
            <input
              className="h-12 w-full rounded-lg border border-[#D5DADF] px-3 text-sm"
              value={slugDraft}
              onChange={(e) => {
                setConfirmChange(false);
                setSlugDraft(e.target.value);
              }}
            />
            {confirmChange ? (
              <p className="text-sm text-[#C0392B]">{t("confirmChange")}</p>
            ) : null}
          </div>
        </div>
      ) : null}
      <ModalFooter onCancel={onClose} cancelLabel={t("close")} onSubmit={() => void saveSlug()} submitLabel={confirmChange ? t("confirmSave") : t("saveSlug")} />
    </ModalShell>
  );
}

function RequestButtons({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}