"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { PageHeader, PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";

type DeviceRow = {
  id: string;
  name: string;
  profile: string;
  status: string;
  outletId: string | null;
};

type PrinterRow = {
  id: string;
  name: string;
  kind: string;
  widthMm: number;
  host: string | null;
  port: number | null;
};

const PROFILES = ["WAITER_KIOSK", "CASHIER", "MANAGER", "KDS"] as const;

export default function DesktopDevicesPage() {
  const t = useTranslations("desktopDevices");
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [printers, setPrinters] = useState<PrinterRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [outletId, setOutletId] = useState("");
  const [host, setHost] = useState("");

  const load = useCallback(() => {
    return fetch("/api/admin/desktop-devices")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
      .then((d) => {
        setDevices(Array.isArray(d?.devices) ? d.devices : []);
        setPrinters(Array.isArray(d?.printers) ? d.printers : []);
        setError(null);
      })
      .catch(() => setError(t("failed")));
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function approve(id: string, profile: string) {
    const res = await fetch(`/api/admin/desktop-devices/${id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile }),
    });
    if (!res.ok) {
      setError(t("failed"));
      return;
    }
    await load();
  }

  async function revoke(id: string) {
    const res = await fetch(`/api/admin/desktop-devices/${id}/revoke`, { method: "POST" });
    if (!res.ok) {
      setError(t("failed"));
      return;
    }
    await load();
  }

  async function addPrinter() {
    const res = await fetch("/api/admin/desktop-printers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        outletId: outletId.trim(),
        kind: host.trim() ? "NETWORK" : "USB",
        widthMm: 80,
        host: host.trim(),
        port: host.trim() ? 9100 : null,
      }),
    });
    if (!res.ok) {
      setError(t("failed"));
      return;
    }
    setName("");
    setHost("");
    await load();
  }

  function statusLabel(status: string) {
    if (status === "PENDING") return t("pending");
    if (status === "ACTIVE") return t("active");
    if (status === "REVOKED") return t("revoked");
    return status;
  }

  return (
    <section>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {error ? <p role="alert">{error}</p> : null}
      <h2>{t("devices")}</h2>
      {devices.length === 0 ? <p>{t("emptyDevices")}</p> : null}
      <table>
        <thead>
          <tr>
            <th>{t("name")}</th>
            <th>{t("profile")}</th>
            <th>{t("status")}</th>
            <th>{t("outlet")}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {devices.map((device) => (
            <tr key={device.id}>
              <td>{device.name}</td>
              <td>
                <select
                  aria-label={t("profile")}
                  value={device.profile}
                  onChange={(e) => {
                    const profile = e.target.value;
                    setDevices((rows) => rows.map((row) => (row.id === device.id ? { ...row, profile } : row)));
                    void fetch(`/api/admin/desktop-devices/${device.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ profile }),
                    }).then((res) => {
                      if (!res.ok) setError(t("failed"));
                      return load();
                    });
                  }}
                >
                  {PROFILES.map((profile) => (
                    <option key={profile} value={profile}>
                      {profile}
                    </option>
                  ))}
                </select>
              </td>
              <td>{statusLabel(device.status)}</td>
              <td>{device.outletId ?? ""}</td>
              <td>
                {device.status === "PENDING" ? (
                  <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void approve(device.id, device.profile)}>
                    {t("approve")}
                  </button>
                ) : null}
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void revoke(device.id)}>
                  {t("revoke")}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>{t("printers")}</h2>
      {printers.length === 0 ? <p>{t("emptyPrinters")}</p> : null}
      <ul>
        {printers.map((printer) => (
          <li key={printer.id}>
            {printer.name} · {printer.kind} · {printer.widthMm}
            {printer.host ? ` · ${printer.host}:${printer.port ?? ""}` : ""}
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void addPrinter();
        }}
      >
        <label>
          {t("name")}
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t("outlet")}
          <input value={outletId} onChange={(e) => setOutletId(e.target.value)} />
        </label>
        <label>
          {t("host")}
          <input value={host} onChange={(e) => setHost(e.target.value)} />
        </label>
        <button type="submit" className={PRIMARY_BUTTON_CLASS}>
          {t("addPrinter")}
        </button>
      </form>
    </section>
  );
}
