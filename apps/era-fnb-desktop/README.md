# ERA F&B desktop 0.1.4

Windows portable terminal for ERA F&B. Milestone 2.4 adds cash shift open, cash in and cash out, X/Z reports, gün sonu, and a signed update check. Earlier milestones cover the shell, halls and tickets, payments and fiscal, and kitchen routing.

The React frontend uses the ERA design tokens (canvas `#EBEDF0`, accent `#2980B9`) and the ElektraWeb F&B layout: top header, icon sidebar, hall three-column till, checks, payments, KDS, shift, and a devices hub. Windows `MenuBar` / `ShellTabs` are not used.

The shared window, quit, secrets, outbox, and ESC/POS pieces live in `packages/era-desktop-shell`. `apps/era-lab-connector` is unchanged until milestone 2.0b.

Build on Windows: `.\build.ps1`. `cmd/verify-exe` in the shell package takes the expected version as an argument.

Default control plane: `https://api.era-365.online` (platform, not a tenant). A manual server URL is stored only when technician mode is on.
