"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, UserPlus, Users } from "lucide-react";
import {
  CARD_CONTAINER_CLASS,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { useRequireAuth } from "../../../lib/use-require-auth";
import { orchFetch } from "../../../lib/orch-api";
import { useAuth } from "../../../lib/auth-context";

function initials(source: string): string {
  const clean = source.trim();
  const name = clean.split("@")[0] ?? clean;
  const parts = name.split(/[.\-_\s]+/).filter(Boolean);
  const chars =
    parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2);
  return chars.toUpperCase();
}

type Member = {
  userId: string;
  email: string | null;
  role: string;
  isOwner: boolean;
};

type DeactivatedMember = {
  userId: string;
  email: string | null;
  role: string;
  deletedAt: string | null;
  deletedByEmail: string | null;
  reason: string | null;
  source: "MANUAL" | "WORKFORCE_TERMINATION" | null;
};

type HistoryEvent = {
  id: string;
  eventType: string;
  createdAt: string;
  actorEmail: string | null;
  role: string | null;
  previousRole: string | null;
  source: string | null;
  reason: string | null;
};

function formatBaku(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

type OrgInvite = {
  id: string;
  email: string;
  role: string;
  createdAt?: string;
};

type AccessRequest = {
  id: string;
  requester?: { email?: string | null } | null;
  message?: string | null;
  createdAt?: string;
};

const INVITE_ROLES = ["ADMIN", "ACCOUNTANT", "AUDITOR", "HR_MANAGER", "DIRECTOR", "USER"] as const;

type OrgRoleOption = {
  code: string;
  name: string;
  cloneFromCode?: string | null;
};

function isAssignableTeamRole(role: {
  code: string;
  cloneFromCode?: string | null;
}): boolean {
  return role.code !== "OWNER" && role.cloneFromCode !== "OWNER";
}

export default function TeamSettingsPage() {
  const { ready } = useRequireAuth();
  const { token, user, can } = useAuth();
  const canManage = can("api:org.members.write");
  const t = useTranslations("settings");
  const tTeam = useTranslations("settings.team");
  const tCommon = useTranslations("common");

  const [members, setMembers] = useState<Member[]>([]);
  const [deactivated, setDeactivated] = useState<DeactivatedMember[]>([]);
  const [historyOpen, setHistoryOpen] = useState<Member | DeactivatedMember | null>(null);
  const [history, setHistory] = useState<HistoryEvent[]>([]);
  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);
  const [removeReason, setRemoveReason] = useState("");
  const [restoreTarget, setRestoreTarget] = useState<DeactivatedMember | null>(null);
  const [restoreRole, setRestoreRole] = useState("USER");
  const [invites, setInvites] = useState<OrgInvite[]>([]);
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [orgRoles, setOrgRoles] = useState<OrgRoleOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<string>("USER");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [transferUserId, setTransferUserId] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferMsg, setTransferMsg] = useState<string | null>(null);

  const roleLabel = useCallback(
    (role: string): string => {
      try {
        return tTeam(`roles.${role.toLowerCase()}` as "roles.owner");
      } catch {
        return role;
      }
    },
    [tTeam],
  );

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    const [memRes, invRes, reqRes, rolesRes, offRes] = await Promise.all([
      orchFetch("/team/members", { token }),
      orchFetch("/team/invites", { token }),
      orchFetch("/team/access-requests", { token }),
      orchFetch("/platform/v1/access/roles", { token }),
      orchFetch("/team/members/deactivated", { token }),
    ]);
    if (memRes.ok) setMembers((await memRes.json()) as Member[]);
    if (offRes.ok) setDeactivated((await offRes.json()) as DeactivatedMember[]);
    if (invRes.ok) setInvites((await invRes.json()) as OrgInvite[]);
    if (reqRes.ok) setRequests((await reqRes.json()) as AccessRequest[]);
    if (rolesRes.ok) {
      const rows = (await rolesRes.json()) as OrgRoleOption[];
      setOrgRoles(
        rows
          .filter((r) => isAssignableTeamRole(r))
          .map((r) => ({
            code: r.code,
            name: r.name,
            cloneFromCode: r.cloneFromCode ?? null,
          })),
      );
    }
    if (!memRes.ok && !invRes.ok && !reqRes.ok) {
      setError(tTeam("loadFailed"));
    }
  }, [token, tTeam]);

  useEffect(() => {
    if (ready && token) void load();
  }, [ready, token, load]);

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !inviteEmail.trim()) return;
    setBusy(true);
    setFormError(null);
    const res = await orchFetch("/team/invites", {
      method: "POST",
      token,
      body: JSON.stringify({
        email: inviteEmail.trim(),
        organizationRoleCode: inviteRole,
        role: INVITE_ROLES.includes(inviteRole as (typeof INVITE_ROLES)[number])
          ? inviteRole
          : "USER",
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setFormError(await res.text().catch(() => tTeam("actionFailed")));
      return;
    }
    setInviteOpen(false);
    setInviteEmail("");
    setInviteRole("USER");
    await load();
  }

  function explain(body: string): string {
    if (body.includes("CANNOT_DEACTIVATE_SELF")) return tTeam("removeSelf");
    if (body.includes("CANNOT_DEACTIVATE_OWNER")) return tTeam("removeOwner");
    if (body.includes("NOT_DEACTIVATED")) return tTeam("notDeactivated");
    if (body.includes("CANNOT_ASSIGN_OWNER")) return tTeam("cannotAssignOwner");
    return tTeam("actionFailed");
  }

  async function confirmRemove(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !removeTarget) return;
    setBusy(true);
    setFormError(null);
    const res = await orchFetch(`/team/members/${removeTarget.userId}/deactivate`, {
      method: "POST",
      token,
      body: JSON.stringify({ reason: removeReason.trim() || undefined }),
    });
    setBusy(false);
    if (!res.ok) {
      setFormError(explain(await res.text().catch(() => "")));
      return;
    }
    setRemoveTarget(null);
    setRemoveReason("");
    await load();
  }

  async function confirmRestore(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !restoreTarget) return;
    setBusy(true);
    setFormError(null);
    const res = await orchFetch(`/team/members/${restoreTarget.userId}/restore`, {
      method: "POST",
      token,
      body: JSON.stringify({
        organizationRoleCode: restoreRole,
        role: INVITE_ROLES.includes(restoreRole as (typeof INVITE_ROLES)[number])
          ? restoreRole
          : "USER",
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setFormError(explain(await res.text().catch(() => "")));
      return;
    }
    setRestoreTarget(null);
    await load();
  }

  async function openHistory(member: Member | DeactivatedMember) {
    if (!token) return;
    setHistoryOpen(member);
    setHistory([]);
    const res = await orchFetch(`/team/members/${member.userId}/history`, { token });
    if (res.ok) setHistory((await res.json()) as HistoryEvent[]);
  }

  function sourceLabel(source: DeactivatedMember["source"]): string {
    if (source === "MANUAL") return tTeam("sourceManual");
    if (source === "WORKFORCE_TERMINATION") return tTeam("sourceWorkforce");
    return tTeam("sourceUnknown");
  }

  async function revokeInvite(id: string) {
    if (!token) return;
    const res = await orchFetch(`/team/invites/${id}/revoke`, { method: "POST", token });
    if (res.ok) await load();
  }

  async function decide(id: string, approve: boolean) {
    if (!token) return;
    const path = approve
      ? `/team/access-requests/${id}/approve`
      : `/team/access-requests/${id}/decline`;
    const res = await orchFetch(path, {
      method: "POST",
      token,
      body: approve ? JSON.stringify({ role: "USER" }) : undefined,
    });
    if (!res.ok) {
      setError(await res.text().catch(() => tTeam("actionFailed")));
      return;
    }
    await load();
  }

  async function transferOwnership(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !transferUserId.trim()) return;
    if (!window.confirm(tTeam("transferConfirm"))) return;
    setTransferBusy(true);
    setTransferMsg(null);
    setError(null);
    try {
      const res = await orchFetch("/organizations/transfer-ownership", {
        method: "POST",
        token,
        body: JSON.stringify({ newOwnerUserId: transferUserId.trim() }),
      });
      if (!res.ok) {
        setError(await res.text().catch(() => tTeam("transferFailed")));
        return;
      }
      setTransferMsg(tTeam("transferOk"));
      setTransferUserId("");
      await load();
    } finally {
      setTransferBusy(false);
    }
  }

  if (!ready) return null;

  return (
    <>
      <Link href="/workspace" className={`${SECONDARY_BUTTON_CLASS} mb-4 inline-flex`}>
        {t("workspace")}
      </Link>
      <PageHeader
        title={tTeam("title")}
        subtitle={tTeam("subtitle")}
        actions={
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            onClick={() => {
              setFormError(null);
              setInviteOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden />
            {tTeam("invite")}
          </button>
        }
      />

      {error ? (
        <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="space-y-4">
        <section className={`${CARD_CONTAINER_CLASS} overflow-hidden`}>
          <div className="flex items-center gap-2 border-b border-[#EBEDF0] px-4 py-3">
            <Users className="h-4 w-4 text-[#2980B9]" aria-hidden />
            <h2 className="text-sm font-semibold text-[#34495E]">{tTeam("membersTitle")}</h2>
            <span className="ml-auto rounded-full bg-[#EBEDF0] px-2 py-0.5 text-[0.6875rem] font-medium text-[#475569] tabular-nums">
              {members.length}
            </span>
          </div>
          {members.length === 0 ? (
            <p className="p-4 text-sm text-[#7F8C8D]">{tTeam("noMembers")}</p>
          ) : (
            <ul className="divide-y divide-[#EBEDF0]">
              {members.map((m) => {
                const label = m.email ?? m.userId.slice(0, 8);
                return (
                  <li key={m.userId} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EBF5FB] text-xs font-semibold text-[#2980B9]">
                      {initials(label)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#34495E]">{label}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {m.isOwner ? (
                        <span className="rounded-full bg-[#EBF5FB] px-2 py-0.5 text-[0.6875rem] font-medium text-[#2980B9]">
                          {tTeam("ownerBadge")}
                        </span>
                      ) : null}
                      <span className="rounded-full bg-[#EBEDF0] px-2 py-0.5 text-[0.6875rem] font-medium text-[#475569]">
                        {roleLabel(m.role)}
                      </span>
                      <button
                        type="button"
                        className={SECONDARY_BUTTON_CLASS}
                        onClick={() => void openHistory(m)}
                      >
                        {tTeam("history")}
                      </button>
                      {canManage && !m.isOwner && m.userId !== user?.id ? (
                        <button
                          type="button"
                          className={SECONDARY_BUTTON_CLASS}
                          onClick={() => {
                            setFormError(null);
                            setRemoveReason("");
                            setRemoveTarget(m);
                          }}
                        >
                          {tTeam("remove")}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={`${CARD_CONTAINER_CLASS} overflow-hidden`}>
          <div className="flex items-center gap-2 border-b border-[#EBEDF0] px-4 py-3">
            <h2 className="text-sm font-semibold text-[#34495E]">{tTeam("deactivatedTitle")}</h2>
            <span className="ml-auto rounded-full bg-[#EBEDF0] px-2 py-0.5 text-[0.6875rem] font-medium text-[#475569] tabular-nums">
              {deactivated.length}
            </span>
          </div>
          {deactivated.length === 0 ? (
            <p className="p-4 text-sm text-[#7F8C8D]">{tTeam("noDeactivated")}</p>
          ) : (
            <ul className="divide-y divide-[#EBEDF0]">
              {deactivated.map((m) => {
                const label = m.email ?? m.userId.slice(0, 8);
                return (
                  <li key={m.userId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#34495E]">{label}</p>
                      <p className="text-xs text-[#7F8C8D]">
                        {sourceLabel(m.source)}
                        {m.deletedAt ? ` · ${formatBaku(m.deletedAt)}` : ""}
                        {m.deletedByEmail ? ` · ${m.deletedByEmail}` : ""}
                        {m.reason ? ` · ${m.reason}` : ""}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#EBEDF0] px-2 py-0.5 text-[0.6875rem] font-medium text-[#475569]">
                      {roleLabel(m.role)}
                    </span>
                    <button
                      type="button"
                      className={SECONDARY_BUTTON_CLASS}
                      onClick={() => void openHistory(m)}
                    >
                      {tTeam("history")}
                    </button>
                    {canManage ? (
                      <button
                        type="button"
                        className={PRIMARY_BUTTON_CLASS}
                        onClick={() => {
                          setFormError(null);
                          setRestoreRole(
                            m.role && m.role !== "OWNER" ? m.role : "USER",
                          );
                          setRestoreTarget(m);
                        }}
                      >
                        {tTeam("restore")}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={`${CARD_CONTAINER_CLASS} overflow-hidden`}>
          <div className="flex items-center gap-2 border-b border-[#EBEDF0] px-4 py-3">
            <UserPlus className="h-4 w-4 text-[#2980B9]" aria-hidden />
            <h2 className="text-sm font-semibold text-[#34495E]">{tTeam("invitesTitle")}</h2>
            <span className="ml-auto rounded-full bg-[#EBEDF0] px-2 py-0.5 text-[0.6875rem] font-medium text-[#475569] tabular-nums">
              {invites.length}
            </span>
          </div>
          {invites.length === 0 ? (
            <p className="p-4 text-sm text-[#7F8C8D]">{tTeam("noInvites")}</p>
          ) : (
            <ul className="divide-y divide-[#EBEDF0]">
              {invites.map((inv) => (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#34495E]">{inv.email}</p>
                    <p className="text-xs text-[#7F8C8D]">{roleLabel(inv.role)}</p>
                  </div>
                  <button
                    type="button"
                    className={SECONDARY_BUTTON_CLASS}
                    onClick={() => void revokeInvite(inv.id)}
                  >
                    {tTeam("revoke")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${CARD_CONTAINER_CLASS} overflow-hidden`}>
          <div className="flex items-center gap-2 border-b border-[#EBEDF0] px-4 py-3">
            <h2 className="text-sm font-semibold text-[#34495E]">{tTeam("requestsTitle")}</h2>
            <span className="ml-auto rounded-full bg-[#EBEDF0] px-2 py-0.5 text-[0.6875rem] font-medium text-[#475569] tabular-nums">
              {requests.length}
            </span>
          </div>
          {requests.length === 0 ? (
            <p className="p-4 text-sm text-[#7F8C8D]">{tTeam("noPending")}</p>
          ) : (
            <ul className="divide-y divide-[#EBEDF0]">
              {requests.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#34495E]">
                      {r.requester?.email ?? r.id}
                    </p>
                    {r.message ? <p className="text-xs text-[#7F8C8D]">{r.message}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={PRIMARY_BUTTON_CLASS}
                      onClick={() => void decide(r.id, true)}
                    >
                      {tTeam("approve")}
                    </button>
                    <button
                      type="button"
                      className={SECONDARY_BUTTON_CLASS}
                      onClick={() => void decide(r.id, false)}
                    >
                      {tTeam("decline")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${CARD_CONTAINER_CLASS} p-4`}>
          <h2 className="text-sm font-semibold text-[#34495E]">{tTeam("transferTitle")}</h2>
          <p className="mt-1 text-xs text-[#7F8C8D]">{tTeam("transferHint")}</p>
          <form onSubmit={(e) => void transferOwnership(e)} className="mt-3 flex flex-wrap gap-2">
            <select
              className="h-9 min-w-[16rem] rounded-lg border border-[#D5DADF] px-3 text-sm"
              value={transferUserId}
              onChange={(e) => setTransferUserId(e.target.value)}
            >
              <option value="">{tTeam("transferPick")}</option>
              {members
                .filter((m) => !m.isOwner)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {(m.email ?? m.userId) + ` · ${roleLabel(m.role)}`}
                  </option>
                ))}
            </select>
            <button
              type="submit"
              className={PRIMARY_BUTTON_CLASS}
              disabled={transferBusy || !transferUserId}
            >
              {transferBusy ? tCommon("loading") : tTeam("transferSubmit")}
            </button>
          </form>
          {transferMsg ? (
            <p className="mt-2 text-sm text-emerald-700">{transferMsg}</p>
          ) : null}
        </section>
      </div>

      <ModalShell
        open={inviteOpen}
        title={tTeam("inviteTitle")}
        subtitle={tTeam("inviteSubtitle")}
        onClose={() => setInviteOpen(false)}
        closeLabel={tCommon("close")}
      >
        <form onSubmit={(e) => void sendInvite(e)} className="grid gap-3">
          <label className="block text-[0.8125rem] font-medium text-[#34495E]">
            {tTeam("inviteEmail")}
            <input
              type="email"
              className="mt-1 block w-full rounded-lg border border-[#D5DADF] px-2 py-1.5 text-[0.8125rem]"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
              autoFocus
            />
          </label>
          <label className="block text-[0.8125rem] font-medium text-[#34495E]">
            {tTeam("inviteRole")}
            <select
              className="mt-1 block w-full rounded-lg border border-[#D5DADF] px-2 py-1.5 text-[0.8125rem]"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
            >
              {(orgRoles.length > 0
                ? orgRoles.filter(isAssignableTeamRole)
                : INVITE_ROLES.map((r) => ({ code: r, name: roleLabel(r) }))
              ).map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          {formError ? <p className="text-sm text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              onClick={() => setInviteOpen(false)}
            >
              {tCommon("cancel")}
            </button>
            <button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={busy}>
              {busy ? tCommon("loading") : tTeam("send")}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={removeTarget != null}
        title={tTeam("removeTitle")}
        subtitle={tTeam("removeSubtitle")}
        onClose={() => setRemoveTarget(null)}
        closeLabel={tCommon("close")}
      >
        <form onSubmit={(e) => void confirmRemove(e)} className="grid gap-3">
          <p className="text-sm text-[#34495E]">{removeTarget?.email ?? removeTarget?.userId}</p>
          <label className="block text-[0.8125rem] font-medium text-[#34495E]">
            {tTeam("removeReason")}
            <input
              className="mt-1 block w-full rounded-lg border border-[#D5DADF] px-2 py-1.5 text-[0.8125rem]"
              value={removeReason}
              onChange={(e) => setRemoveReason(e.target.value)}
              maxLength={500}
            />
          </label>
          {formError ? <p className="text-sm text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              onClick={() => setRemoveTarget(null)}
            >
              {tCommon("cancel")}
            </button>
            <button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={busy}>
              {busy ? tCommon("loading") : tTeam("remove")}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={restoreTarget != null}
        title={tTeam("restoreTitle")}
        subtitle={tTeam("restoreSubtitle")}
        onClose={() => setRestoreTarget(null)}
        closeLabel={tCommon("close")}
      >
        <form onSubmit={(e) => void confirmRestore(e)} className="grid gap-3">
          {restoreTarget?.source === "WORKFORCE_TERMINATION" ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {tTeam("restoreTerminatedWarning")}
            </p>
          ) : null}
          <label className="block text-[0.8125rem] font-medium text-[#34495E]">
            {tTeam("restoreRole")}
            <select
              className="mt-1 block w-full rounded-lg border border-[#D5DADF] px-2 py-1.5 text-[0.8125rem]"
              value={restoreRole}
              onChange={(e) => setRestoreRole(e.target.value)}
            >
              {(orgRoles.length > 0
                ? orgRoles.filter(isAssignableTeamRole)
                : INVITE_ROLES.map((r) => ({ code: r, name: roleLabel(r) }))
              ).map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          {formError ? <p className="text-sm text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              onClick={() => setRestoreTarget(null)}
            >
              {tCommon("cancel")}
            </button>
            <button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={busy}>
              {busy ? tCommon("loading") : tTeam("restore")}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={historyOpen != null}
        title={tTeam("historyTitle")}
        subtitle={historyOpen?.email ?? historyOpen?.userId ?? ""}
        onClose={() => setHistoryOpen(null)}
        closeLabel={tCommon("close")}
      >
        {history.length === 0 ? (
          <p className="text-sm text-[#7F8C8D]">{tTeam("historyEmpty")}</p>
        ) : (
          <ul className="max-h-80 divide-y divide-[#EBEDF0] overflow-y-auto">
            {history.map((event) => (
              <li key={event.id} className="py-2 text-sm">
                <p className="font-medium text-[#34495E]">
                  {tTeam(`events.${event.eventType}` as "events.JOINED")}
                </p>
                <p className="text-xs text-[#7F8C8D]">
                  {formatBaku(event.createdAt)}
                  {event.actorEmail ? ` · ${event.actorEmail}` : ""}
                  {event.previousRole && event.role
                    ? ` · ${roleLabel(event.previousRole)} → ${roleLabel(event.role)}`
                    : event.role
                      ? ` · ${roleLabel(event.role)}`
                      : ""}
                  {event.reason ? ` · ${event.reason}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </ModalShell>
    </>
  );
}
