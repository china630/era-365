# Clinic — package assign v3 window

## Status

Accepted, 2026-12-16. Super-admin only. Not SHIPPED / not Pilot. The previous window stays for everyone else.

## Decision

A button beside `+` opens `PackageAssignV3Modal` only when `isPlatformSuperAdmin` is true.

- One stepper per procedure sets the package count. Paid seats are a separate red count. A full package day is not turned into a paid seat by the stepper.
- Empty future cells take a click. A dot opens move, delete, or, for a paid dot, reverse-with-refund.
- Reverse calls the existing extra-reverse path and still requires `api:procedures.issue_ticket.write`. The reason (at least 7 characters) is stored on `PROCEDURE_PAID_STORNO`. The existing reverse route is unchanged.
- Unplaced days stay on screen only while the window is open. Each day has its own paid button, plus one button for every such day, plus “continue free” (disabled when no later legal day exists).
- Super-admin reschedule on the episode card lists only days and times `legalMoveTargets` accepts, and saves through v3 commit. Other roles keep the existing picker. The old reschedule route is unchanged.
- Zone edit from the dot stays on `v3/session-params` (PR-4). A partial regime from this window would clear apply mode, so this window does not send one.

## Consequences

New orders still have no cabin id (see the v3 commit ADR). Playwright for this window is not part of the mocked clinic project.
