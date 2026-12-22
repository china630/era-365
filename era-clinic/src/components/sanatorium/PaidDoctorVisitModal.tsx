"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CatalogField,
  DatePicker,
  Field,
  FieldSelect,
  MODAL_CHECKBOX_CLASS,
  ModalFooter,
  ModalShell,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { todayBakuYmd, bakuDateDisplay } from "@/lib/baku-day";
import { pickL10n, type L10n } from "@/domain/catalog/diagnostic-catalog-shared";

type PatientHit = { id: string; refCode: string; fullName: string };
type Practitioner = { id: string; code: string; fullName: string };
type CatalogItem = {
  code: string;
  titleAz: string | null;
  titleRu: string | null;
  titleEn: string | null;
  amountNet: number;
};
type WindowLookup = {
  covered: boolean;
  suggestedVisitContext: "STANDALONE" | "WITH_TREATMENT" | "ADDITIONAL_IN_COURSE";
  entitlement?: { validUntilYmd: string; doctorName: string };
};

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
};

export function PaidDoctorVisitModal({ open, onClose, onCreated }: Props) {
  const t = useTranslations("paidDoctorVisit");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PatientHit[]>([]);
  const [patientRefId, setPatientRefId] = useState("");
  const [registerNew, setRegisterNew] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [sex, setSex] = useState<"MALE" | "FEMALE" | "UNKNOWN" | "">("");
  const [finCode, setFinCode] = useState("");
  const [passportNumber, setPassportNumber] = useState("");
  const [issuingCountry, setIssuingCountry] = useState("AZ");
  const [phone, setPhone] = useState("");
  const [visitContext, setVisitContext] = useState<
    "STANDALONE" | "WITH_TREATMENT" | "ADDITIONAL_IN_COURSE"
  >("STANDALONE");
  const [serviceCode, setServiceCode] = useState("");
  const [practitionerId, setPractitionerId] = useState("");
  const [visitDate, setVisitDate] = useState(todayBakuYmd());
  const [visitTime, setVisitTime] = useState("");
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [doctors, setDoctors] = useState<Practitioner[]>([]);
  const [windowInfo, setWindowInfo] = useState<WindowLookup | null>(null);
  const [forceNewPaid, setForceNewPaid] = useState(false);
  const [busy, setBusy] = useState(false);

  const selectedService = catalog.find((row) => row.code === serviceCode);
  const price = selectedService?.amountNet ?? 0;

  useEffect(() => {
    if (!open) return;
    setQ("");
    setHits([]);
    setPatientRefId("");
    setRegisterNew(false);
    setFirstName("");
    setLastName("");
    setSex("");
    setFinCode("");
    setPassportNumber("");
    setPhone("");
    setVisitContext("STANDALONE");
    setServiceCode("");
    setForceNewPaid(false);
    setWindowInfo(null);
    setVisitDate(todayBakuYmd());
    setVisitTime("");
    void fetch("/api/paid-visit-entitlements?catalog=1")
      .then((r) => r.json())
      .then((d) => {
        const items = Array.isArray(d.items) ? (d.items as CatalogItem[]) : [];
        setCatalog(items);
        if (items[0]?.code) setServiceCode(items[0].code);
        const rows = Array.isArray(d.doctors) ? (d.doctors as Practitioner[]) : [];
        setDoctors(rows);
        if (rows[0]?.id) setPractitionerId(rows[0].id);
      });
  }, [open]);

  useEffect(() => {
    if (!open || registerNew) return;
    const needle = q.trim();
    if (needle.length < 2) {
      setHits([]);
      return;
    }
    const handle = window.setTimeout(() => {
      void fetch(`/api/paid-visit-entitlements?q=${encodeURIComponent(needle)}`)
        .then((r) => r.json())
        .then((d) => {
          setHits(Array.isArray(d.items) ? d.items : []);
        });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [open, q, registerNew]);

  useEffect(() => {
    if (!open || !patientRefId || !practitionerId) {
      setWindowInfo(null);
      return;
    }
    void fetch(
      `/api/paid-visit-entitlements?patientRefId=${encodeURIComponent(patientRefId)}&practitionerId=${encodeURIComponent(practitionerId)}`,
    )
      .then((r) => r.json())
      .then((d: WindowLookup) => {
        setWindowInfo(d);
        if (d.suggestedVisitContext) setVisitContext(d.suggestedVisitContext);
        if (!d.covered) setForceNewPaid(false);
      });
  }, [open, patientRefId, practitionerId]);

  const catalogOptions = useMemo(
    () =>
      catalog.map((row) => ({
        value: row.code,
        label: `${pickL10n({ az: row.titleAz || row.code, ru: row.titleRu || row.code, en: row.titleEn || row.code }, locale)} · ${row.amountNet.toFixed(2)} ₼`,
      })),
    [catalog, locale],
  );

  async function submit() {
    if (!registerNew && !patientRefId) {
      showApiError({ error: t("patientRequired") });
      return;
    }
    if (registerNew && (!firstName.trim() || !lastName.trim() || !sex)) {
      showApiError({ error: t("registerRequired") });
      return;
    }
    if (registerNew && !finCode.trim() && !passportNumber.trim()) {
      showApiError({ error: t("idRequired") });
      return;
    }
    if (!serviceCode || !practitionerId) {
      showApiError({ error: t("serviceRequired") });
      return;
    }
    setBusy(true);
    const scheduledAt = visitDate
      ? `${visitDate}T${visitTime.trim() || "09:00"}`
      : null;
    const res = await fetch("/api/paid-doctor-visits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientRefId: registerNew ? undefined : patientRefId,
        newPatient: registerNew
          ? {
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              sex,
              phone: phone.trim() || undefined,
              finCode: finCode.trim() || undefined,
              passportNumber: passportNumber.trim() || undefined,
              issuingCountry: passportNumber.trim() ? issuingCountry : undefined,
            }
          : undefined,
        practitionerId,
        serviceCode,
        visitContext,
        scheduledAt,
        forceNewPaid,
      }),
    });
    setBusy(false);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(body, tc("failed"));
      return;
    }
    showSuccess(body.covered ? t("createdCovered") : t("createdAwaitingPay"));
    onCreated();
    onClose();
  }

  return (
    <ModalShell open={open} title={t("title")} onClose={onClose}>
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className={MODAL_CHECKBOX_CLASS}
            checked={registerNew}
            onChange={(e) => {
              setRegisterNew(e.target.checked);
              setPatientRefId("");
            }}
          />
          {t("registerNew")}
        </label>
        {registerNew ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Field preset="shortText" label={t("firstName")} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <Field preset="shortText" label={t("lastName")} value={lastName} onChange={(e) => setLastName(e.target.value)} />
            <FieldSelect
              preset="select"
              label={t("sex")}
              value={sex}
              onChange={(e) => setSex(e.target.value as typeof sex)}
            >
              <option value="">{t("sexEmpty")}</option>
              <option value="MALE">{t("sexMale")}</option>
              <option value="FEMALE">{t("sexFemale")}</option>
            </FieldSelect>
            <Field preset="phone" label={t("phone")} value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Field preset="fin" label={t("fin")} value={finCode} onChange={(e) => setFinCode(e.target.value)} />
            <Field
              preset="shortText"
              label={t("passport")}
              value={passportNumber}
              onChange={(e) => setPassportNumber(e.target.value)}
            />
          </div>
        ) : (
          <>
            <Field
              preset="longText"
              label={t("searchPatient")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("searchPlaceholder")}
            />
            <FieldSelect
              label={t("patient")}
              preset="selectWide"
              value={patientRefId}
              onChange={(e) => setPatientRefId(e.target.value)}
            >
              <option value="">{t("selectPatient")}</option>
              {hits.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.fullName} ({row.refCode})
                </option>
              ))}
            </FieldSelect>
          </>
        )}
        <FieldSelect
          preset="selectWide"
          label={t("visitContext")}
          value={visitContext}
          onChange={(e) =>
            setVisitContext(e.target.value as typeof visitContext)
          }
        >
          <option value="STANDALONE">{t("contextStandalone")}</option>
          <option value="WITH_TREATMENT">{t("contextWithTreatment")}</option>
          <option value="ADDITIONAL_IN_COURSE">{t("contextAdditional")}</option>
        </FieldSelect>
        <CatalogField
          kind="SEARCHABLE"
          label={t("service")}
          value={serviceCode}
          emptyLabel="—"
          options={catalogOptions}
          onChange={(next) => setServiceCode(String(next ?? ""))}
        />
        <FieldSelect
          label={t("doctor")}
          preset="selectWide"
          value={practitionerId}
          onChange={(e) => setPractitionerId(e.target.value)}
        >
          {doctors.map((row) => (
            <option key={row.id} value={row.id}>
              {row.fullName} ({row.code})
            </option>
          ))}
        </FieldSelect>
        <DatePicker
          label={t("visitDate")}
          value={visitDate}
          onChange={setVisitDate}
          placeholder={tc("datePlaceholder")}
          openCalendarLabel={tc("openCalendar")}
        />
        <Field
          preset="time"
          label={t("visitTime")}
          value={visitTime}
          onChange={(e) => setVisitTime(e.target.value)}
          placeholder="09:00"
        />
        {windowInfo?.covered && windowInfo.entitlement && !forceNewPaid ? (
          <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {t("coveredBanner", {
              date: bakuDateDisplay(windowInfo.entitlement.validUntilYmd),
            })}
          </p>
        ) : (
          <p className={`text-sm ${TEXT_MUTED_CLASS}`}>
            {t("priceNote", { price: price.toFixed(2) })}
          </p>
        )}
        {windowInfo?.covered ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className={MODAL_CHECKBOX_CLASS}
              checked={forceNewPaid}
              onChange={(e) => setForceNewPaid(e.target.checked)}
            />
            {t("forceNewPaid")}
          </label>
        ) : null}
      </div>
      <ModalFooter
        onCancel={onClose}
        onSubmit={() => void submit()}
        cancelLabel={tc("cancel")}
        submitLabel={busy ? "…" : tc("save")}
      />
    </ModalShell>
  );
}
