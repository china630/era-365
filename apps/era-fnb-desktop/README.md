# ERA F&B desktop 0.2.0

Windows portable terminal for ERA F&B. Milestone 2.4 adds cash shift open, cash in and cash out, X/Z reports, gün sonu, and a signed update check. Earlier milestones cover the shell, halls and tickets, payments and fiscal, and kitchen routing.

The React frontend uses the ERA design tokens (canvas `#EBEDF0`, accent `#2980B9`). The hall defaults to Elektra mode: outlet cards, a full-screen table chessboard, then a three-column order screen. Classic three-column till stays available from the header toggle. Checks, payments, KDS, shift, and the devices hub are unchanged. Windows `MenuBar` / `ShellTabs` are not used.

The shared window, quit, secrets, outbox, and ESC/POS pieces live in `packages/era-desktop-shell`. `apps/era-lab-connector` is unchanged until milestone 2.0b.

Build on Windows: `.\build.ps1` (runs `wails3 generate bindings` then frontend + `wails3 build`). `cmd/verify-exe` in the shell package takes the expected version as an argument.

Default control plane: `https://api.era-365.online` (platform, not a tenant). A manual server URL is stored only when technician mode is on.

Staff login uses `POST /api/auth/login` with header `X-Era-Standalone-Auth: 1` and optional body `orgNo` (six-digit ERA ID on SHARED pool). The client accepts either a direct Nest JSON body or the Next BFF envelope with `token` for bearer calls to `/api/fnb/desktop/v1/*`.
