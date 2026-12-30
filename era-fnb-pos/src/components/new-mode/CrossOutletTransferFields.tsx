"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { MODAL_INPUT_CLASS } from "@era/satellite-kit/ui";
import {
  fetchTransferTargetOutlets,
  fetchTransferTargetTables,
} from "@/lib/api/outlet-transfer";

type OutletRow = { id: string; code: string; name: string };

type TableRow = {
  id: string;
  code: string;
  name?: string | null;
  state: string;
  openTicketId?: string | null;
};

type Props = {
  enabled: boolean;
  currentOutletId?: string | null;
  targetOutletId: string;
  onTargetOutletId: (id: string) => void;
  onForeignTablesLoaded?: (tables: TableRow[]) => void;
  onForeignOpenTicketsLoaded?: (
    rows: Array<{
      id: string;
      totalAzn?: string | number;
      table?: { code?: string; name?: string | null } | null;
    }>,
  ) => void;
};

export function CrossOutletTransferFields({
  enabled,
  currentOutletId,
  targetOutletId,
  onTargetOutletId,
  onForeignTablesLoaded,
  onForeignOpenTicketsLoaded,
}: Props) {
  const t = useTranslations("newMode.ops");
  const [outlets, setOutlets] = useState<OutletRow[]>([]);

  useEffect(() => {
    if (!enabled) return;
    void fetchTransferTargetOutlets()
      .then(({ data }) => setOutlets(data.outlets ?? []))
      .catch(() => setOutlets([]));
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !targetOutletId || targetOutletId === currentOutletId) return;
    void fetchTransferTargetTables(targetOutletId)
      .then(({ data }) => {
        onForeignTablesLoaded?.(data.tables ?? []);
        onForeignOpenTicketsLoaded?.(data.openTickets ?? []);
      })
      .catch(() => {
        onForeignTablesLoaded?.([]);
        onForeignOpenTicketsLoaded?.([]);
      });
  }, [
    enabled,
    targetOutletId,
    currentOutletId,
    onForeignTablesLoaded,
    onForeignOpenTicketsLoaded,
  ]);

  if (!enabled) return null;

  return (
    <label className="mt-2 block text-sm">
      {t("transferTargetOutlet")}
      <select
        className={`${MODAL_INPUT_CLASS} mt-1`}
        value={targetOutletId}
        onChange={(e) => onTargetOutletId(e.target.value)}
      >
        <option value={currentOutletId ?? ""}>{t("transferSameOutlet")}</option>
        {outlets.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}