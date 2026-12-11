"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { KeyRound } from "lucide-react";
import {
  CARD_CONTAINER_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";
import { useRequireAuth } from "../../../lib/use-require-auth";
import { useAuth } from "../../../lib/auth-context";
import { cpAdminFetch } from "../../../lib/cp-admin-fetch";

type SecretRow = {
  name: string;
  source: "db" | "env" | "missing";
  rotatedAt: string | null;
  rotation: "allowed" | "keyring" | "data-key";
};

export default function ManagedSecretsPage() {
  const { ready } = useRequireAuth();
  const { user } = useAuth();
  const t = useTranslations("managedSecrets");
  const [rows, setRows] = useState<SecretRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await cpAdminFetch("managed-secrets");
    if (!res.ok) {
      setError(t("loadFailed"));
      return;
    }
    const body = (await res.json()) as { secrets?: SecretRow[] };
    setRows(body.secrets ?? []);
  }, [t]);

  useEffect(() => {
    if (ready && user?.isSuperAdmin) void load();
  }, [ready, user?.isSuperAdmin, load]);

  async function rotate(name: string) {
    setBusy(name);
    setError(null);
    const res = await cpAdminFetch(`managed-secrets/${encodeURIComponent(name)}/rotate`, {
      method: "POST",
    });
    setBusy(null);
    if (res.status === 403) {
      setError(t("lockedHint"));
      return;
    }
    if (!res.ok) {
      setError(t("rotateFailed"));
      return;
    }
    await load();
  }

  if (!ready) return null;
  if (!user?.isSuperAdmin) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        <PageHeader title={t("title")} subtitle={t("adminOnly")} leading={<KeyRound aria-hidden />} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} leading={<KeyRound aria-hidden />} />
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      <section className={`${CARD_CONTAINER_CLASS} overflow-x-auto p-4`}>
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th className="py-2 pr-3 font-medium">{t("colName")}</th>
              <th className="py-2 pr-3 font-medium">{t("colSource")}</th>
              <th className="py-2 pr-3 font-medium">{t("colRotated")}</th>
              <th className="py-2 font-medium">{t("colAction")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name} className="border-t border-neutral-200">
                <td className="py-2 pr-3 font-mono text-xs">{row.name}</td>
                <td className="py-2 pr-3">{t(`source.${row.source}`)}</td>
                <td className="py-2 pr-3">
                  {row.rotatedAt ? bakuDateTimeDisplay(row.rotatedAt) : t("never")}
                </td>
                <td className="py-2">
                  {row.rotation === "keyring" || row.rotation === "data-key" ? (
                    <span className="text-xs">
                      {row.rotation === "data-key" ? t("lockedDataHint") : t("lockedHint")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={busy === row.name ? SECONDARY_BUTTON_CLASS : PRIMARY_BUTTON_CLASS}
                      disabled={busy !== null}
                      onClick={() => void rotate(row.name)}
                    >
                      {t("rotate")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
