# ERA F&B desktop 0.1.0

Windows portable terminal for ERA F&B. Milestone 2.0 is the shell: organisation resolve (`product=fnb`), staff login, device approval, policy and catalog cache, outbox, and the print driver scaffold. It does not sell checks yet.

The shared window, quit, secrets, outbox, and ESC/POS pieces live in `packages/era-desktop-shell`. `apps/era-lab-connector` is unchanged until milestone 2.0b.

Build on Windows: `.\build.ps1`. `cmd/verify-exe` in the shell package takes the expected version as an argument.

Default control plane: `https://api.era-365.online` (platform, not a tenant). A manual server URL is stored only when technician mode is on.
