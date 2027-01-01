# Architecture decision records (ADR)

Platform-wide ADRs stay in this directory root. Satellites with large surface area use subfolders:

| Satellite | Index |
|-----------|--------|
| Clinic | [clinic/README.md](./clinic/README.md) — common/, lab/, sanatorium/ |
| Hotel PMS | [hotel/README.md](./hotel/README.md) — fo/, cashier/, common/ |
| F&B POS | [fnb/README.md](./fnb/README.md) — common/ |
| CRM | [crm/README.md](./crm/README.md) |

## Conventions

1. **Subsystem split:** When a single ADR file grows beyond **~30 KB** or mixes unrelated menus/screens, add a dedicated ADR under that satellite's subsystem folder and link it from the satellite README. Keep operative rules in the main file; move dated amendment chains to a sibling `*-history.md` linked from the top.
2. **Competitor / gap / benchmark analysis** belongs in [docs/archive/competitors/](../archive/competitors/) (reference only), not under `docs/adr/`.
3. **Stubs:** Legacy paths at `docs/adr/<name>.md` may remain as move stubs for old links; canonical path is the subsystem file.
4. **Language:** ADR prose in English (ERA standard); chat with agents may be Russian.

## CRM / bank

Other satellites keep their existing layout until they hit the size threshold above.
