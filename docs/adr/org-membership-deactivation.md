# ADR: Organization membership deactivation, restore, and role history

**Status:** Accepted  
**Date:** 2026-12-14  
**Relates:** [workforce-identity-and-hr-provisioning.md](./workforce-identity-and-hr-provisioning.md), [cp-domain-permissions-and-rbac.md](./cp-domain-permissions-and-rbac.md)

## Context

`OrganizationMembership` already had `deletedAt`, `deletedByUserId`, and `deletedReason`. Team could invite and transfer ownership, but not deactivate a member. Workforce `terminate` set the employment to `TERMINATED`, revoked role bindings and manual grants, and emitted `STAFF_DEACTIVATED`. It left the membership active.

### Could a terminated employee still log in before this change?

Yes, into the orchestrator and into satellites that use SSO.

- Login, refresh, switch-organization, and SSO ticket minting all treat a membership as active when `deletedAt` is null. Terminate did not set `deletedAt`.
- Access JWTs are stateless (default 12h). `JwtAuthGuard` verified the signature and expiry only. It did not re-read the membership.
- Refresh tokens are also stateless JWTs (default 7d). Refresh rejects a membership only when `deletedAt` is set, which terminate did not do.
- `STAFF_DEACTIVATED` revokes local satellite staff logins where a handler exists (clinic, hotel, F&B, retail). Logistics, construction, CRM, auto, and wholesale have no staff-provision handler; those owners and managers enter by SSO, which still succeeded.
- Other organizations of the same user were already unaffected, because terminate is scoped to one employment's `organizationId`.
- There is no refresh-token table. Revocation means the membership row, checked on refresh and (after this change) on every access-token use for that `organizationId`.

## Decision

### D1 — Soft deactivation is not termination

Owner or admin (`api:org.members.write`, owner bypass via `isOwner`) may deactivate a member from Team.

- The actor cannot deactivate themselves.
- The organization owner cannot be deactivated. Ownership must be transferred first. Workforce terminate of an employment whose `platformUserId` is the owner fails with `CANNOT_TERMINATE_OWNER_MEMBERSHIP` before the employment is updated.
- Deactivation sets `deletedAt`, `deletedByUserId`, `deletedReason` (optional), and `deactivationSource` (`MANUAL` or `WORKFORCE_TERMINATION`). The row is not deleted. `isHome` is cleared so another membership can become home.
- Team deactivation does not change `WorkforceEmployment.status` and does not open a termination prompt.
- Workforce terminate calls the same deactivation immediately after it revokes bindings, in the same request. Satellite events are not emitted a second time (`revokeSatellites: false`). If the employment has no `platformUserId`, there is no membership to deactivate.

### D2 — This organization only

Login, refresh, switch-organization, SSO exchange, and SSO ticket mint already ignore `deletedAt` rows. `verifyAccessToken` now also rejects a token whose `organizationId` membership is missing or deactivated, so an existing access JWT cannot keep acting in that org. A token for another org is checked only against that org.

Buyer-portal invite and grant revoke accept a Control Plane admin JWT only after the same membership check: the token's `organizationId` membership must exist and `deletedAt` must be null. A deactivated admin's still-valid signature is not enough. Service tokens and super-admin tokens are unchanged.

Satellite revocation on manual deactivation loads employments where `organizationId` and `platformUserId` match, revokes active role bindings and open manual grants, and emits `STAFF_DEACTIVATED`. Employment status stays as it was. Restore does not re-provision those bindings and does not set a terminated employment back to `ACTIVE`. HR uses the existing reprovision path when satellite login should return.

### D3 — Restore

Owner or admin restores a deactivated membership with an explicit role (default: the role still stored on the row). `deletedAt`, actor, reason, and source are cleared. A membership whose source was `WORKFORCE_TERMINATION` is restored with `employmentRemainsTerminated: true`. The Team dialog warns that the employment stays terminated.

Restore, invite, access-request approval, and invite accept cannot assign `OWNER` or a custom role whose `cloneFromCode` is `OWNER`. The API returns `403 CANNOT_ASSIGN_OWNER`. `CreateInviteDto`, `ApproveAccessDto`, and `RestoreMemberDto` reject `role: OWNER` and `organizationRoleCode: OWNER` with the same code. Team invite and restore dialogs hide those roles. Ownership moves only through `POST /organizations/transfer-ownership`.

If the membership is already deactivated and workforce terminate runs, `deactivationSource` is updated to `WORKFORCE_TERMINATION` so restore still warns that the employment stays terminated.

Enabling the employee cabinet refuses a deactivated membership instead of clearing `deletedAt`.

### D4 — Append-only history

`audit_logs` and `workforce_role_bindings.created_at` / `updated_at` do not record invite, join, role change, deactivation, restore, or ownership transfer. New table `organization_membership_events` is append-only.

Events: `INVITED`, `JOINED`, `ROLE_CHANGED`, `ROLE_BINDING_GRANTED`, `ROLE_BINDING_REVOKED`, `DEACTIVATED`, `RESTORED`, `OWNERSHIP_TRANSFERRED`.

The migration backfills `JOINED` from `joined_at` and the current role, `DEACTIVATED` from existing `deleted_at`, and binding grant/revoke from `workforce_role_bindings` (`REVOKED` uses `updated_at`, because bindings have no `revoked_at`). It does not rewrite or delete memberships.

Deactivate and restore also append chained `audit_logs` rows `MEMBERSHIP_DEACTIVATED` and `MEMBERSHIP_RESTORED`.

### D5 — Out of scope

Holding membership delete stays a different entity. A pre-existing ownership-dispute HARD path still hard-deletes the incumbent membership; Team does not use that path.

## Consequences

- A terminated employee with a platform user can no longer log in or act in that organization, including SSO. Local satellite staff for that employment were already revoked by terminate.
- Restore of a terminated employee returns orchestrator access only.
- `AC-CP-TEAM-ACCESS` stays Scaffold 🟡 (no PRD sentence, no field UAT) and out of the BE rollup. `AC-CP-WF` is not reopened.
