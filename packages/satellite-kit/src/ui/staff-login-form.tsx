"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import type { Locale } from "@era/i18n-common";
import type { OrchestratorMembershipDto } from "@era/contracts";
import {
  AUTH_FIELD_GROUP_CLASS,
  AUTH_FIELD_LABEL_CLASS,
  AUTH_FORM_STACK_CLASS,
  AuthLoginCard,
  type AuthLoginCardLabels,
} from "./auth-login-card";
import {
  CARD_CONTAINER_CLASS,
  FORM_INPUT_CLASS,
  MODAL_FOOTER_PRIMARY_CLASS,
} from "./design-system";
import type { StaffLoginFormLabels } from "./staff-login-labels";

export type StaffLoginSubmitInput = {
  /** Login, phone, or email */
  identifier: string;
  password: string;
  organizationId?: string;
};

export type StaffLoginFormProps = {
  locale: Locale;
  labels: StaffLoginFormLabels;
  /** Host wires server verify (Orchestrator S2S or local BFF). */
  onSubmitCredentials: (
    input: StaffLoginSubmitInput,
  ) => Promise<
    | { ok: true; memberships: OrchestratorMembershipDto[]; defaultOrganizationId?: string | null }
    | { ok: false; error: string }
  >;
  /** Called after credentials (+ optional org pick). */
  onCompleteLogin: (input: StaffLoginSubmitInput) => Promise<void>;
  busy?: boolean;
  error?: string;
  localeControl?: ReactNode;
  formExtras?: ReactNode;
  forgotPasswordHref?: string;
};

export function StaffLoginForm({
  locale,
  labels,
  onSubmitCredentials,
  onCompleteLogin,
  busy: busyProp,
  error: errorProp,
  localeControl,
  formExtras,
  forgotPasswordHref,
}: StaffLoginFormProps) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memberships, setMemberships] = useState<OrchestratorMembershipDto[] | null>(
    null,
  );
  const [organizationId, setOrganizationId] = useState("");

  const cardLabels: AuthLoginCardLabels = {
    loginTitle: labels.loginTitle,
    loginId: labels.loginId,
    email: labels.loginId,
    password: labels.password,
    submitLogin: labels.submitLogin,
    submitBusy: labels.submitBusy,
    needAccount: "",
    registerOrgLink: "",
    viewPricing: "",
    userAgreement: "",
    footerLegalNavAria: "",
    footerFaq: "",
    footerTerms: "",
    footerPrivacy: "",
    footerStatus: "",
  };

  async function handleCredentialSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await onSubmitCredentials({
        identifier: identifier.trim(),
        password,
      });
      if (!result.ok) {
        setError(result.error || labels.loginFailed);
        return;
      }
      if (result.memberships.length > 1) {
        setMemberships(result.memberships);
        const home =
          result.memberships.find((m) => m.isHome) ?? result.memberships[0];
        setOrganizationId(
          result.defaultOrganizationId ?? home?.organizationId ?? "",
        );
        return;
      }
      const org =
        result.defaultOrganizationId ??
        result.memberships[0]?.organizationId ??
        undefined;
      await onCompleteLogin({
        identifier: identifier.trim(),
        password,
        organizationId: org,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleOrgPick(e: FormEvent) {
    e.preventDefault();
    if (!organizationId.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onCompleteLogin({
        identifier: identifier.trim(),
        password,
        organizationId: organizationId.trim(),
      });
    } catch {
      setError(labels.loginFailed);
    } finally {
      setBusy(false);
    }
  }

  if (memberships && memberships.length > 1) {
    return (
      <div className={CARD_CONTAINER_CLASS}>
        <form className={AUTH_FORM_STACK_CLASS} onSubmit={handleOrgPick}>
          <h1 className="text-xl font-semibold text-[#2C3E50]">
            {labels.pickOrganizationTitle}
          </h1>
          <p className="text-sm text-[#5D6D7E]">{labels.pickOrganizationHint}</p>
          <label className={AUTH_FIELD_GROUP_CLASS}>
            <span className={AUTH_FIELD_LABEL_CLASS}>{labels.organization}</span>
            <select
              className={FORM_INPUT_CLASS}
              value={organizationId}
              onChange={(ev) => setOrganizationId(ev.target.value)}
              disabled={busy || busyProp}
            >
              {memberships.map((m) => (
                <option key={m.organizationId} value={m.organizationId}>
                  {m.organizationName ?? m.organizationId}
                </option>
              ))}
            </select>
          </label>
          {(error ?? errorProp) ? (
            <p className="text-sm text-red-600" role="alert">
              {error ?? errorProp}
            </p>
          ) : null}
          <button
            type="submit"
            className={MODAL_FOOTER_PRIMARY_CLASS}
            disabled={busy || busyProp || !organizationId}
          >
            {busy || busyProp ? labels.submitBusy : labels.continue}
          </button>
        </form>
        {localeControl}
      </div>
    );
  }

  return (
    <AuthLoginCard
      locale={locale}
      labels={cardLabels}
      loginId={identifier}
      password={password}
      onLoginIdChange={setIdentifier}
      onPasswordChange={setPassword}
      onSubmit={handleCredentialSubmit}
      busy={busy || busyProp}
      error={error ?? errorProp ?? undefined}
      emailMode={false}
      localeControl={localeControl}
      formExtras={
        <>
          {formExtras}
          {forgotPasswordHref && labels.forgotPassword ? (
            <p className="text-center text-sm">
              <a href={forgotPasswordHref} className="text-[#2980B9] hover:underline">
                {labels.forgotPassword}
              </a>
            </p>
          ) : null}
        </>
      }
      showAccountLinks={false}
    />
  );
}