/**
 * Single ERA lab demo firm — public SoT for satellite/finance demo overlays.
 * Secrets (owner password, cashier/waiter PINs) live in env / local credentials
 * and are resolved only via `@era/contracts/lab-demo-server` (server-side).
 */
export const ERA_LAB_DEMO = {
  taxId: "0123456789",
  publicOrgNumber: 100_000,
  ownerEmail: "owner@demo.com",
  ownerLogin: "owner",
  cafeName: "ERA Lab Kafe",
} as const;

export type EraLabDemo = typeof ERA_LAB_DEMO;
