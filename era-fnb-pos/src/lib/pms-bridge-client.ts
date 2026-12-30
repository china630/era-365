/**
 * HTTP client for era-hotel-pms bridge (doc/openapi/fnb-pos-pms-bridge.yaml).
 * S2S base URL SoR = SatelliteEndpoint peer resolve (in-cluster). Settings hotel URL
 * is last-resort only and never a public trap from inside Docker.
 */

import { todayBakuYmd } from "@era/satellite-kit/time";

import { getSecret } from "@era/satellite-kit/secrets";
export type RoomChargePayload = {
  reservationId?: string;
  roomNumber?: string;
  revenueCode: string;
  amount: number;
  description: string;
  outletCode: string;
  externalTicketId?: string;
  productSku?: string;
  qty?: number;
  warehouseCode?: string;
};

export type InHouseGuest = {
  reservationId: string;
  roomNumber: string;
  guestName: string;
  allowRoomCharge: boolean;
  creditLimit?: number | null;
  denyReason?: string | null;
  balanceHint?: number;
};

function bridgeHeaders(organizationId?: string): Record<string, string> {
  const secret = getSecret("POS_BRIDGE_SECRET").trim();
  if (!secret) throw new Error("POS_BRIDGE_SECRET is not configured");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Pos-Bridge-Secret": secret,
  };
  const org = organizationId?.trim();
  if (org) headers["x-era-organization-id"] = org;
  return headers;
}

/**
 * Hotel tenant for S2S: hub / parent when F&B is a commercial DEPARTMENT, else self.
 * Same rule as room-charge and Clinic settlement.
 */
export async function resolveHotelOrganizationId(
  explicitOrganizationId?: string,
): Promise<string> {
  if (explicitOrganizationId?.trim()) return explicitOrganizationId.trim();
  const { resolveOperatingMode, resolveSettlementPolicy } = await import(
    "@era/satellite-kit"
  );
  const { requestOrganizationId } = await import("@/lib/request-organization");
  const orgId = requestOrganizationId();
  const [mode, policy] = await Promise.all([
    resolveOperatingMode(orgId),
    resolveSettlementPolicy(orgId),
  ]);
  return (
    policy.hubOrganizationId?.trim() ||
    mode.parentOrgId?.trim() ||
    orgId
  );
}

/**
 * Resolve Hotel PMS base for S2S.
 * 1) peer registry / hairpin on hotel hub/parent, then F&B self if different
 * 2) legacy settings hotelPmsUrl from **F&B** org profile only if peer fails
 *    and URL is not a public trap in Docker
 */
export async function resolvePmsBaseUrl(
  organizationId?: string,
): Promise<string | null> {
  if (await isPmsStubMode(organizationId)) return null;
  const hotelOrg = (
    organizationId?.trim() || (await resolveHotelOrganizationId())
  ).trim();
  if (!hotelOrg) return null;

  const { requestOrganizationId } = await import("@/lib/request-organization");
  const fnbOrg = requestOrganizationId().trim() || hotelOrg;
  const peerOrgs = [hotelOrg];
  if (fnbOrg && fnbOrg !== hotelOrg) peerOrgs.push(fnbOrg);

  const { PEER_SATELLITE_HOTEL, resolvePeerSatelliteBaseUrl } = await import(
    "@era/satellite-kit"
  );
  for (const org of peerOrgs) {
    try {
      const peer = await resolvePeerSatelliteBaseUrl({
        organizationId: org,
        satelliteKey: PEER_SATELLITE_HOTEL,
      });
      const base = peer.baseUrl?.trim().replace(/\/$/, "") ?? "";
      if (base) return base;
    } catch {
      /* try next org / settings */
    }
  }

  try {
    const {
      getFnbIntegrationSettings,
      normalizePublicOrigin,
    } = await import("@/lib/fnb-integration-settings");
    // Settings JSON lives on the F&B commercial org, not the hotel hub id.
    const fromSettings = normalizePublicOrigin(
      (await getFnbIntegrationSettings(fnbOrg)).hotelPmsUrl,
    );
    if (!fromSettings) return null;
    const { isRunningInsideDocker, isPublicOrchestratorUrl } = await import(
      "@era/satellite-kit"
    );
    if (isRunningInsideDocker() && isPublicOrchestratorUrl(fromSettings)) {
      return null;
    }
    return fromSettings;
  } catch {
    return null;
  }
}

/** @deprecated use resolvePmsBaseUrl — kept for call-site clarity in this module */
async function pmsBaseUrl(organizationId?: string): Promise<string | null> {
  return resolvePmsBaseUrl(organizationId);
}

export async function isPmsStubMode(organizationId?: string): Promise<boolean> {
  const { isPmsStubForOrg } = await import("@/lib/fnb-settings");
  return isPmsStubForOrg(organizationId);
}

export async function postRoomCharge(
  payload: RoomChargePayload,
  idempotencyKey?: string,
): Promise<{ ok: boolean; status: number; body: unknown }> {
  if (await isPmsStubMode()) {
    return {
      ok: true,
      status: 201,
      body: {
        stub: true,
        idempotent: false,
        chargeId: `stub-${idempotencyKey ?? crypto.randomUUID()}`,
        ...payload,
      },
    };
  }

  const hotelOrg = await resolveHotelOrganizationId();
  if (!hotelOrg) throw new Error("hotelOrganizationId required for hotel room charge");
  const { requestOrganizationId } = await import("@/lib/request-organization");
  const fnbOrg = requestOrganizationId();
  const {
    checkChannelEnabledLive,
    SatelliteChannelDisabledError,
  } = await import("@era/satellite-kit");
  const channelOk = await checkChannelEnabledLive({
    fromOrgId: fnbOrg,
    fromSatelliteKey: "industry_fnb_pos",
    toOrgId: hotelOrg,
    toSatelliteKey: "industry_hotel_pms",
    kind: "FOLIO_POST",
  });
  if (!channelOk) {
    throw new SatelliteChannelDisabledError("FOLIO_POST");
  }
  const base = await pmsBaseUrl(hotelOrg);
  if (!base) throw new Error("Hotel PMS peer URL is not configured");
  const headers: Record<string, string> = {
    ...bridgeHeaders(hotelOrg),
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  const res = await fetch(`${base}/api/pos/room-charge`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      ...payload,
      organizationId: hotelOrg,
    }),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

export type GuestEntitlements = {
  found: boolean;
  breakfastIncluded?: boolean;
  mealPlanCode?: string | null;
  allInclusive?: boolean;
};

export async function fetchGuestEntitlements(input: {
  roomNumber?: string;
  reservationId?: string;
}): Promise<GuestEntitlements | null> {
  if (await isPmsStubMode()) {
    return { found: true, breakfastIncluded: true, mealPlanCode: "BB", allInclusive: false };
  }
  const hotelOrg = await resolveHotelOrganizationId();
  const base = await pmsBaseUrl(hotelOrg);
  if (!base) return null;
  const q = new URLSearchParams();
  if (input.roomNumber) q.set("roomNumber", input.roomNumber);
  if (input.reservationId) q.set("reservationId", input.reservationId);
  const res = await fetch(`${base}/api/pms/guest-entitlements?${q}`, {
    headers: bridgeHeaders(hotelOrg),
  });
  if (!res.ok) return null;
  return res.json() as Promise<GuestEntitlements>;
}

export type BuffetGuestNightDay = { date: string; pax: number };

/** Daily pax from hotel occupancy series for buffet guest-nights sync. */
export async function fetchBuffetGuestNightPax(args: {
  fromYmd: string;
  toYmd: string;
  organizationId?: string;
}): Promise<{ days: BuffetGuestNightDay[] } | null> {
  if (await isPmsStubMode()) {
    return {
      days: [
        { date: args.fromYmd, pax: 40 },
        { date: args.toYmd, pax: 42 },
      ].filter((d, i, a) => a.findIndex((x) => x.date === d.date) === i),
    };
  }
  const hotelOrg = await resolveHotelOrganizationId(args.organizationId);
  const base = await pmsBaseUrl(hotelOrg);
  if (!base) return null;
  const q = new URLSearchParams({ from: args.fromYmd, to: args.toYmd });
  const res = await fetch(`${base}/api/pms/buffet-guest-nights?${q}`, {
    headers: bridgeHeaders(hotelOrg),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as {
    days?: BuffetGuestNightDay[];
  } | null;
  if (!body || !Array.isArray(body.days)) return null;
  return {
    days: body.days.map((d) => ({
      date: String(d.date).slice(0, 10),
      pax: Math.max(0, Math.floor(Number(d.pax) || 0)),
    })),
  };
}

export type InHouseGuestsOutcome =
  | { status: "ok"; guests: InHouseGuest[] }
  | { status: "unavailable" };

/** Opt-in for new-mode guest search — surfaces PMS outage vs empty list. */
export async function listInHouseGuestsWithStatus(
  query?: string,
): Promise<InHouseGuestsOutcome> {
  if (await isPmsStubMode()) {
    if (!query) return { status: "ok", guests: [] };
    return {
      status: "ok",
      guests: [
        {
          reservationId: "00000000-0000-4000-8000-000000000201",
          roomNumber: query.replace(/\D/g, "") || query,
          guestName: "Stub Guest",
          allowRoomCharge: true,
          creditLimit: 500,
          denyReason: null,
        },
      ],
    };
  }

  const hotelOrg = await resolveHotelOrganizationId();
  const base = await pmsBaseUrl(hotelOrg);
  if (!base) return { status: "unavailable" };
  const params = query ? `?query=${encodeURIComponent(query)}` : "";
  let res: Response;
  try {
    res = await fetch(`${base}/api/pms/in-house${params}`, {
      headers: bridgeHeaders(hotelOrg),
      cache: "no-store",
    });
  } catch {
    return { status: "unavailable" };
  }
  if (!res.ok) return { status: "unavailable" };
  const guests = (await res.json()) as InHouseGuest[];
  return { status: "ok", guests: Array.isArray(guests) ? guests : [] };
}

/** Classic callers: always a JSON array; empty list when PMS URL missing or HTTP not OK. */
export async function listInHouseGuests(query?: string): Promise<InHouseGuest[]> {
  if (await isPmsStubMode()) {
    if (!query) return [];
    return [
      {
        reservationId: "00000000-0000-4000-8000-000000000201",
        roomNumber: query.replace(/\D/g, "") || query,
        guestName: "Stub Guest",
        allowRoomCharge: true,
        creditLimit: 500,
        denyReason: null,
      },
    ];
  }

  const hotelOrg = await resolveHotelOrganizationId();
  const base = await pmsBaseUrl(hotelOrg);
  if (!base) return [];
  const params = query ? `?query=${encodeURIComponent(query)}` : "";
  const res = await fetch(`${base}/api/pms/in-house${params}`, {
    headers: bridgeHeaders(hotelOrg),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const guests = (await res.json()) as InHouseGuest[];
  return Array.isArray(guests) ? guests : [];
}

const PMS_SHIFT_REPORT_TIMEOUT_MS = 5_000;

export async function reportPosShiftStatusBestEffort(
  payload: {
    outletCode: string;
    status: "OPEN" | "CLOSED";
    shiftId?: string;
    closedAt?: string;
  },
  organizationId: string,
): Promise<void> {
  try {
    await Promise.race([
      reportPosShiftStatus(payload, organizationId),
      new Promise<void>((_resolve, reject) => {
        setTimeout(() => reject(new Error("PMS shift report timeout")), PMS_SHIFT_REPORT_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    console.warn(
      "fnb-pms-shift-report-best-effort-failed",
      JSON.stringify({
        outletCode: payload.outletCode,
        status: payload.status,
        shiftId: payload.shiftId ?? null,
        message: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}

export async function reportPosShiftStatus(
  payload: {
    outletCode: string;
    status: "OPEN" | "CLOSED";
    shiftId?: string;
    closedAt?: string;
  },
  organizationId?: string,
): Promise<void> {
  if (await isPmsStubMode(organizationId)) return;
  const hotelOrg = await resolveHotelOrganizationId(organizationId);
  const base = await pmsBaseUrl(hotelOrg);
  if (!base) throw new Error("Hotel PMS peer URL is not configured");
  const res = await fetch(`${base}/api/pms/pos-shift-status`, {
    method: "PUT",
    headers: bridgeHeaders(hotelOrg),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Hotel did not record POS shift ${payload.status} for ${payload.outletCode}`);
  }
}

export type ActiveBanquetEvent = {
  id: string;
  eventName: string;
  eventDate: string;
  pax: number;
  status: string;
  referenceNo?: string | null;
};

export async function listActiveBanquets(): Promise<ActiveBanquetEvent[]> {
  if (await isPmsStubMode()) {
    const today = todayBakuYmd();
    return [
      {
        id: "00000000-0000-4000-8000-beo000001",
        eventName: "Wedding reception",
        eventDate: today,
        pax: 120,
        status: "CONFIRMED",
        referenceNo: "BQ-2026-001",
      },
      {
        id: "00000000-0000-4000-8000-beo000002",
        eventName: "Corporate lunch",
        eventDate: today,
        pax: 45,
        status: "CONFIRMED",
        referenceNo: "BQ-2026-002",
      },
    ];
  }

  const hotelOrg = await resolveHotelOrganizationId();
  const base = await pmsBaseUrl(hotelOrg);
  if (!base) return [];

  const today = todayBakuYmd();
  const res = await fetch(
    `${base}/api/banquets?status=CONFIRMED&from=${today}&to=${today}`,
    { headers: bridgeHeaders(hotelOrg), cache: "no-store" },
  );
  if (!res.ok) return [];

  const data = (await res.json()) as { events?: ActiveBanquetEvent[] };
  return Array.isArray(data.events) ? data.events : [];
}
