# era-desktop-shell

Shared Go and React shell for ERA desktop apps. F&B (`apps/era-fnb-desktop`) consumes it. The lab connector keeps its own copy until milestone 2.0b.

Go module: `era/desktop-shell` with a `replace` in the app. React sources are imported through the Vite alias `@era/desktop-shell`, not the root npm workspace.

`node scripts/parity-check.mjs` prints files that still differ from `apps/era-lab-connector`. It does not edit either tree.
