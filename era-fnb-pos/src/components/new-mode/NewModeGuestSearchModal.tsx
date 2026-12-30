"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ModalShell,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";

export type InHouseGuestRow = {
  reservationId: string;
  roomNumber: string;
  guestName: string;
  allowRoomCharge: boolean;
  denyReason?: string | null;
};

type Props = {
  open: boolean;
  onClose: () => void;
  linkTicketId?: string | null;
  onLinked?: () => void;
};

function parseInHouseRows(data: unknown): InHouseGuestRow[] {
  if (Array.isArray(data)) return data as InHouseGuestRow[];
  if (data && typeof data === "object" && Array.isArray((data as { guests?: unknown }).guests)) {
    return (data as { guests: InHouseGuestRow[] }).guests;
  }
  return [];
}

export default function NewModeGuestSearchModal({ open, onClose, linkTicketId, onLinked }: Props) {
  const t = useTranslations("newMode.guestSearch");
  const tf = useTranslations("floor");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [hotelError, setHotelError] = useState(false);
  const [rows, setRows] = useState<InHouseGuestRow[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setHotelError(false);
    try {
      const res = await fetch("/api/in-house?includeUnavailable=1");
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && typeof data === "object" && (data as { unavailable?: boolean }).unavailable)) {
        setHotelError(true);
        setRows([]);
        return;
      }
      setRows(parseInHouseRows(data));
    } finally {
      setLoading(false);
    }
  }, []);

  async function search() {
    const q = query.trim();
    if (!q) {
      await loadAll();
      return;
    }
    setLoading(true);
    setHotelError(false);
    try {
      const res = await fetch(
        `/api/in-house?includeUnavailable=1&query=${encodeURIComponent(q)}`,
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && typeof data === "object" && (data as { unavailable?: boolean }).unavailable)) {
        setHotelError(true);
        setRows([]);
        return;
      }
      setRows(parseInHouseRows(data));
    } finally {
      setLoading(false);
    }
  }

  async function linkGuest(guest: InHouseGuestRow) {
    if (!linkTicketId) return;
    if (!guest.allowRoomCharge) {
      showApiError({
        error: guest.denyReason?.trim() || tf("guestRoomChargeBlocked"),
      });
      return;
    }
    const res = await fetch(`/api/tickets/${linkTicketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomChargeReservationId: guest.reservationId,
        guestName: guest.guestName,
        roomNumber: guest.roomNumber,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, tf("guestLinkFailed"));
      return;
    }
    onLinked?.();
    onClose();
  }

  return (
    <ModalShell open={open} onClose={onClose} title={t("title")}>
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <input
            type="search"
            className={`${MODAL_INPUT_CLASS} min-w-0 flex-1`}
            placeholder={t("queryPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void search();
            }}
          />
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void search()}>
            {t("search")}
          </button>
        </div>
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void loadAll()}>
          {t("showAll")}
        </button>
        {loading ? <p className="text-sm text-[#7F8C8D]">{t("loading")}</p> : null}
        {hotelError ? (
          <div className="rounded-lg border border-[#F5B7B1] bg-[#FDEDEC] p-3 text-sm">
            <p>{t("hotelUnavailable")}</p>
            <button type="button" className={`${SECONDARY_BUTTON_CLASS} mt-2`} onClick={() => void search()}>
              {t("retry")}
            </button>
          </div>
        ) : null}
        {!loading && !hotelError && rows.length === 0 ? (
          <p className="text-sm text-[#7F8C8D]">{t("empty")}</p>
        ) : null}
        {rows.length > 0 ? (
          <div className="max-h-[min(50vh,24rem)] overflow-auto rounded-lg border border-[#EBEDF0]">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-[#F4F6F7] text-xs uppercase text-[#7F8C8D]">
                <tr>
                  <th className="px-3 py-2">{t("colRoom")}</th>
                  <th className="px-3 py-2">{t("colGuest")}</th>
                  <th className="px-3 py-2">{t("colCharge")}</th>
                  {linkTicketId ? <th className="px-3 py-2" /> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.reservationId} className="border-t border-[#EBEDF0]">
                    <td className="px-3 py-2 font-medium">{row.roomNumber}</td>
                    <td className="px-3 py-2">{row.guestName}</td>
                    <td className="px-3 py-2">
                      {row.allowRoomCharge ? (
                        t("chargeAllowed")
                      ) : (
                        <span className="text-[#C0392B]">
                          {row.denyReason?.trim() || t("chargeBlocked")}
                        </span>
                      )}
                    </td>
                    {linkTicketId ? (
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          className="h-10 rounded-lg bg-[#2980B9] px-3 text-xs font-semibold text-white disabled:opacity-40"
                          disabled={!row.allowRoomCharge}
                          onClick={() => void linkGuest(row)}
                        >
                          {t("linkToCheck")}
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}