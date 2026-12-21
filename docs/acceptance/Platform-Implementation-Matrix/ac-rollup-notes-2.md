
**Edition / wave rollup (BE only)** = worst(AUTH, BILL, MDM, WF, SA, INT, BIND, CFG, TOPO) → **🟡** (TOPO).  
AC-CP-TOPO is **in Scaffold BE rollup** (owner 2026-08-18). Do **not** mark TOPO Scaffold ✅ from API scaffold alone. TOPO ✅ (later) still ≠ SaaS pool sellable.  
**AC-CP-RBAC is out of BE rollup** (matrix SCREEN / field UAT open) — does not darken Scaffold BE.  
**AC-CP-ORG-PROFILE is out of BE rollup** until Pilot UAT (API+SCREEN + negatives landed; not Scaffold ✅).  
**AC-CP-WF-JOB is out of BE rollup** (job architecture API+SCREEN; UAT open; not Scaffold ✅) — does not darken hub AC-CP-WF ✅.  
**AC-CP-CHANNELS is out of BE rollup** (API+SCREEN + negatives; UAT open; not Scaffold ✅) — does not darken BE.  
**AC-CP-DOC is out of BE rollup** (document register API+SCREEN; UAT open; not Scaffold ✅) — does not darken BE.  
**AC-CP-PAY-METHODS is out of BE rollup** (API+SCREEN; negatives + UAT open; not Scaffold ✅) — does not darken BE.  
**AC-CP-SITE is out of BE rollup** (public marketing site API+SCREEN; read-path contract specs only, not a full HTTP negative suite; UAT open; not Scaffold ✅) — does not darken BE.  
**AC-CP-SECRETS is out of BE rollup** (encrypted store + SuperAdmin list; field cutover; not Scaffold ✅) — does not darken BE.
**AC-CP-SUPPORT is out of BE rollup** (API/SCREEN; unit negatives only; UAT open; not Scaffold ✅) — does not darken BE.
**AC-CP-TEAM-ACCESS is out of BE rollup** (Team deactivate/restore API+SCREEN; UAT open; not Scaffold ✅) — does not darken BE and does not reopen AC-CP-WF.

**Civil date labels (2026-10-30, controls 2026-10-31):** Workforce request intervals, the read-only hire date, and the migration “last updated” label render `дд.мм.гггг` via `bakuDateDisplay`. Floor, self-service absence, subscription coverage, and MDM birth-date fields are kit `DatePicker`. Values stay `YYYY-MM-DD`. No Scaffold ✅ / Pilot change.

**Kit CatalogField combobox dismiss (2026-11-02):** SEARCHABLE/ENTITY_REF list portals close on outside `pointerdown`/`focusin`, Escape, and clear (no sticky reopen after ×; `disabled` closes). CLI-37 SHIPPED deepen; not a new AC row; does **not** reopen any Scaffold ✅ / Pilot.

**Kit FieldGroupBox + 1px density (2026-11-02):** `FieldGroupBox`/`FieldPanel` legend-on-border; global label→control 1px; `OPS_HOT` uses `CHIP_*`. CLI-37 SHIPPED deepen; not a new AC; Scaffold/Pilot untouched.  
Do not call this table «product readiness».

### Residual register
