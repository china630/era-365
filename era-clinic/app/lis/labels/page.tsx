"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  Field,
  FieldTextarea,
  FORM_STACK_CLASS,
  LIST_PAGE_SHELL_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { DEFAULT_TSPL_LABEL_BODY } from "@/domain/lis/lis-label-template";

type TemplateRow = {
  id: string;
  name: string;
  language: string;
  widthMm: number;
  heightMm: number;
  isDefault: boolean;
};

export default function LisLabelTemplatesAdminPage() {
  const t = useTranslations("lisLabelTemplates");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [form, setForm] = useState({
    name: "",
    language: "TSPL",
    widthMm: 50,
    heightMm: 25,
    body: DEFAULT_TSPL_LABEL_BODY,
  });

  const languageOptions = [
    { value: "TSPL", label: "TSPL" },
    { value: "PDF", label: "PDF" },
  ];

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/lis-label-templates");
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { templates: TemplateRow[] };
    setRows(data.templates);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createTemplate() {
    if (!form.name.trim()) {
      showApiError({ error: t("nameRequired") });
      return;
    }
    const res = await fetch("/api/admin/lis-label-templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, isDefault: rows.length === 0 }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    setForm((f) => ({ ...f, name: "" }));
    await load();
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <section className={`${CARD_CONTAINER_CLASS} mb-6 p-4`}>
        <div className={FORM_STACK_CLASS}>
          <Field
            label={t("name")}
            preset="shortText"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("language")}
            value={form.language}
            options={languageOptions}
            onChange={(v) => setForm({ ...form, language: String(v ?? "TSPL") })}
          />
          <FieldTextarea
            label={t("body")}
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            rows={10}
          />
          <div>
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void createTemplate()}>
              {t("create")}
            </button>
          </div>
        </div>
      </section>

      <section className={CARD_CONTAINER_CLASS}>
        <table className={DATA_TABLE_CLASS}>
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("name")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("language")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("size")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("default")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS}>{row.name}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.language}</td>
                <td className={DATA_TABLE_TD_CLASS}>
                  {row.widthMm}×{row.heightMm} mm
                </td>
                <td className={DATA_TABLE_TD_CLASS}>
                  {row.isDefault ? (
                    <span className="inline-flex rounded-md bg-emerald-500/10 px-2 py-0.5 text-[12px] text-emerald-800">
                      ✓
                    </span>
                  ) : (
                    <span className={TEXT_MUTED_CLASS}>—</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr className={DATA_TABLE_TR_CLASS}>
                <td colSpan={4} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                  {t("empty")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
