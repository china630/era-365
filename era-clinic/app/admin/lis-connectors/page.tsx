"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  Field,
  FORM_STACK_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

type ConnectorRow = {
  id: string;
  name: string;
  status: string;
  lastSeenAt: string | null;
  appVersion: string | null;
  printerName: string | null;
};

export default function LisConnectorsAdminPage() {
  const t = useTranslations("lisConnectors");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<ConnectorRow[]>([]);
  const [pairing, setPairing] = useState<{ pairingCode: string; connectorId: string } | null>(null);
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/lis-connectors");
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { connectors: ConnectorRow[] };
    setRows(data.connectors);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createConnector() {
    const res = await fetch("/api/admin/lis-connectors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() || "Lab PC" }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { pairingCode: string; connectorId: string };
    setPairing({ pairingCode: data.pairingCode, connectorId: data.connectorId });
    showSuccess(tc("saved"));
    setName("");
    await load();
  }

  async function revoke(id: string) {
    const res = await fetch(`/api/admin/lis-connectors/${id}/revoke`, { method: "POST" });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    await load();
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <section className={CARD_CONTAINER_CLASS}>
        <div className={FORM_STACK_CLASS}>
          <Field
            label={t("name")}
            preset="shortText"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void createConnector()}>
            {t("create")}
          </button>
          {pairing ? (
            <p className={TEXT_MUTED_CLASS}>
              {t("pairingCode")}: <strong>{pairing.pairingCode}</strong> ({pairing.connectorId})
            </p>
          ) : null}
        </div>
      </section>
      <section className={DATA_TABLE_CLASS}>
        <table className="w-full text-sm">
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("name")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("status")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("lastSeen")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("printer")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS}>{row.name}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.status}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.lastSeenAt?.slice(0, 19) ?? "—"}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.printerName ?? "—"}</td>
                <td className={DATA_TABLE_TD_CLASS}>
                  <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void revoke(row.id)}>
                    {t("revoke")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}