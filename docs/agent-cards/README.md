# Agent cards

Short scope for a pinned cloud agent. The long module map is an index when it was split; open one section file. Coverage rows are `docs/coverage/<id>.md`, not the whole matrix.

| id | dir | port | card | long map |
|---|---|---|---|---|
| orchestrator | era-orchestrator | 4000 | [orchestrator.md](orchestrator.md) | docs/module-maps/orchestrator.md |
| finance | era-finance-core | 4100 | [finance.md](finance.md) | docs/module-maps/finance-core.md |
| data-hub | era-data-hub | 4200 | [data-hub.md](data-hub.md) | docs/module-maps/data-hub.md |
| bank-core | era-bank-core | 4300 | [bank-core.md](bank-core.md) | stub only |
| hotel | era-hotel-pms | 3201 | [hotel.md](hotel.md) | docs/module-maps/hotel-pms.md |
| fnb | era-fnb-pos | 3202 | [fnb.md](fnb.md) | docs/module-maps/fnb-pos.md |
| clinic | era-clinic | 3203 | [clinic.md](clinic.md) | docs/module-maps/clinic.md |
| retail | era-retail-pos | 3204 | [retail.md](retail.md) | docs/module-maps/retail-pos.md |
| logistics | era-logistics | 3205 | [logistics.md](logistics.md) | docs/module-maps/logistics.md |
| construction | era-construction | 3206 | [construction.md](construction.md) | docs/module-maps/construction.md |
| crm | era-crm | 3207 | [crm.md](crm.md) | docs/module-maps/crm.md |
| auto-service | era-auto-service | 3208 | [auto-service.md](auto-service.md) | docs/module-maps/auto-service.md |
| wholesale | era-wholesale | 3209 | [wholesale.md](wholesale.md) | docs/module-maps/wholesale.md |
| bank | era-bank | 3210 | [bank.md](bank.md) | docs/module-maps/bank.md |
| bank-dbo | era-bank-dbo | 3211 | [bank-dbo.md](bank-dbo.md) | docs/module-maps/bank-dbo.md |
| lab-connector | apps/era-lab-connector | 9245 | [lab-connector.md](lab-connector.md) | docs/module-maps/lab-connector.md |
| shared-packages | packages | n/a | [shared-packages.md](shared-packages.md) | docs/ECOSYSTEM_LAWS.md |

## Routing

1. **Start** with `docs/agent-cards/<id>.md` only — not other satellites' source trees.
2. **Default edit surface** = card `owns` paths (`agent-scope` comment).
3. **Cross-module** stays allowed when the task names it: paths on `shared_read_only`, `allow_with_note`, or explicit `era-orchestrator` / `packages/*` / another `era-*` app — document why in the PR.
4. **Acceptance docs**: update only your satellite's `docs/coverage/<id>.md` plus that product's Implementation/Product-Readiness rows (rule 71). Do not read `UI-COVERAGE-BOARD.md` or alien Implementation-Matrix files whole — `rg` the capability id.
5. **Long maps** (`docs/module-maps/...`): open the section the task names, not the full file.

## How to launch a pinned agent for a satellite

At most four pinned agents run at the same time. Copy the message below, fill `<id>` and `<task>`, and send it as the first cloud-agent message. The same text is in the root `README.md`.

## First message (copy, fill `<id>` and `<task>`)

ERA · `<id>`

You are the pinned agent for `<id>`. Read `AGENTS.md` (Cursor Cloud section), `.cursor/rules/00-era-core.mdc`, then `docs/agent-cards/<id>.md`. Do not read other satellites. Open the long module map only for sections the card lists.

Branch `cursor/<id>-<topic>` from `origin/dev`; PR into `dev`. Before the PR run `node scripts/cloud/era-scope-check.mjs --card <id>` and the commands from the card's Commands section. Report per `01-era-dod` with real output; `NOT RUN: <reason>` for the rest.

Task: `<task>`.

Reply in this same thread so context stays. After 7 idle days the subscription ends; start a new agent with this same template. The card replaces re-reading the tree.
