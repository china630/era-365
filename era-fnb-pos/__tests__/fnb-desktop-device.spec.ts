import {
  approveDevice,
  buildPolicy,
  hashSecret,
  heartbeatDevice,
  readRegisterStatus,
  recordClientOp,
  registerDevice,
  revokeDevice,
  validatePrinter,
  type DeviceRow,
} from "@/lib/services/fnb-desktop.service";

function row(partial: Partial<DeviceRow> = {}): DeviceRow {
  return {
    id: "dev-1",
    organizationId: "org-1",
    outletId: "out-1",
    installId: "install-1",
    name: "Till 1",
    profile: "CASHIER",
    status: "PENDING",
    tokenHash: null,
    tokenPending: null,
    claimSecretHash: null,
    tokenDeliveredAt: null,
    appVersion: "0.1.0",
    hostname: "till",
    lastSeenAt: null,
    lastError: null,
    outboxDepth: 0,
    revokedAt: null,
    ...partial,
  };
}

describe("fnb desktop device", () => {
  const now = new Date("2026-12-11T08:00:00.000Z");

  it("registers pending without a device token and rotates the claim", async () => {
    const created: DeviceRow[] = [];
    const result = await registerDevice({
      organizationId: "org-1",
      installId: "install-1",
      name: "Till 1",
      outletId: "out-1",
      now,
      outletExists: true,
      existing: null,
      create: async (next) => {
        const saved = { ...next, id: "dev-1" };
        created.push(saved);
        return saved;
      },
      save: async (next) => next,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body.status).toBe("PENDING");
    expect(result.body.claimSecret).toEqual(expect.any(String));
    expect(created[0].tokenHash).toBeNull();
    expect(created[0].claimSecretHash).toBe(hashSecret(result.body.claimSecret!));
  });

  it("approves, delivers the token once, and heartbeats until revoke", async () => {
    let current = row();
    const approved = await approveDevice({
      row: current,
      profile: "MANAGER",
      outletId: "out-1",
      outletExists: true,
      now,
      save: async (next) => {
        current = next;
        return next;
      },
    });
    expect(approved.ok).toBe(true);
    expect(current.tokenHash).toBe(hashSecret(current.tokenPending!));
    expect(approved.ok && approved.body.device).not.toHaveProperty("token");

    const claim = "claim-secret";
    current = { ...current, claimSecretHash: hashSecret(claim) };
    const first = await readRegisterStatus({
      row: current,
      claim,
      now,
      save: async (next) => {
        current = next;
        return next;
      },
    });
    expect(first.ok && first.body.token).toEqual(expect.any(String));
    expect(current.tokenPending).toBeNull();
    const second = await readRegisterStatus({
      row: current,
      claim,
      now,
      save: async (next) => next,
    });
    expect(second.ok && second.body.token).toBeUndefined();

    const beat = await heartbeatDevice({
      row: current,
      appVersion: "0.1.0",
      outboxDepth: 2,
      now,
      save: async (next) => {
        current = next;
        return next;
      },
    });
    expect(beat.ok).toBe(true);
    expect(current.outboxDepth).toBe(2);

    const revoked = await revokeDevice({
      row: current,
      now,
      save: async (next) => {
        current = next;
        return next;
      },
    });
    expect(revoked.ok).toBe(true);
    const denied = await heartbeatDevice({
      row: current,
      now,
      save: async (next) => next,
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.status).toBe(401);
  });

  it("builds a policy with an empty printer list", () => {
    const policy = buildPolicy({
      row: row({ status: "ACTIVE", tokenHash: "abc" }),
      outletName: "Main hall",
      printers: [],
      switches: {
        "payments.bankRefFieldsEnabled": false,
        "payments.bankSlipReconcileMode": "DAILY_TOTAL",
        "fiscal.cashlessEntryMode": "MANUAL_TENDER",
        "payments.allowedSplitCombos": "ALL",
      },
      now,
    });
    expect(policy.apiVersion).toBe("1");
    expect(policy.minClientVersion).toBe("0.1.0");
    expect(policy.printers).toEqual([]);
    expect(policy.switches["payments.bankRefFieldsEnabled"]).toBe("false");
    expect(policy.fiscalRoute).toBe("NOT_CONFIGURED");
    expect(policy.printRoutes).toEqual({
      ADISYON: "LOCAL",
      PRECHECK: "LOCAL",
      PAYMENT_RECEIPT: "LOCAL",
      REFUND_SLIP: "LOCAL",
      KITCHEN_TICKET: "NETWORK",
      BAR_TICKET: "NETWORK",
    });
    expect(policy.kitchenRoutes).toEqual([]);
    expect(policy.kdsWarnMin).toBe(10);
    expect(policy.printerBinding).toBeNull();
  });

  it("rejects a network printer without a host and replays a client op", async () => {
    const bad = validatePrinter({ name: "Kitchen", kind: "NETWORK", widthMm: 80, host: "", port: 9100 });
    expect(bad.ok).toBe(false);
    const good = validatePrinter({ name: "Kitchen", kind: "NETWORK", widthMm: 58, host: "10.0.0.8", port: 9100 });
    expect(good.ok && good.body.host).toBe("10.0.0.8");
    const first = await recordClientOp({
      existing: null,
      save: async () => ({ responseJson: { ok: true, n: 1 } }),
    });
    const second = await recordClientOp({
      existing: { responseJson: { ok: true, n: 1 } },
      save: async () => {
        throw new Error("must not save twice");
      },
    });
    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.responseJson).toEqual({ ok: true, n: 1 });
  });
});
