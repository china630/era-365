import { z } from "zod";

/** Device token prefix for ERA Lab Connector (mirrors attendance `att_`). */
export const LIS_CONNECTOR_TOKEN_PREFIX = "lisc_";

export const lisConnectorStatusSchema = z.enum(["PENDING", "ACTIVE", "REVOKED"]);
export type LisConnectorStatus = z.infer<typeof lisConnectorStatusSchema>;

export const lisSendModeSchema = z.enum([
  "AUTO_SEND",
  "TECH_REVIEW",
  "CAPTURE_ONLY",
  "AUTO_PUBLISH",
]);
export type LisSendMode = z.infer<typeof lisSendModeSchema>;

export const lisPrintJobStatusSchema = z.enum([
  "QUEUED",
  "SENT",
  "PRINTED",
  "FAILED",
  "EXPIRED",
]);
export type LisPrintJobStatus = z.infer<typeof lisPrintJobStatusSchema>;

export const lisResultSetStateSchema = z.enum([
  "APPLIED",
  "HELD",
  "UNMATCHED",
  "DUPLICATE",
  "REJECTED",
]);
export type LisResultSetState = z.infer<typeof lisResultSetStateSchema>;

export const lisPairRequestSchema = z.object({
  orgCode: z.string().regex(/^\d{6}$/),
  pairingCode: z.string().regex(/^\d{8}$/),
  machineFingerprint: z.string().trim().min(16).max(128),
  appVersion: z.string().trim().min(1).max(64),
});
export type LisPairRequest = z.infer<typeof lisPairRequestSchema>;

export const lisPairResponseSchema = z.object({
  connectorId: z.string().min(1),
  token: z.string().startsWith(LIS_CONNECTOR_TOKEN_PREFIX),
  organization: z.object({
    id: z.string().min(1),
    code: z.string().regex(/^\d{6}$/),
    name: z.string().optional(),
  }),
  apiBase: z.string().url(),
});
export type LisPairResponse = z.infer<typeof lisPairResponseSchema>;

export const lisProfileStatusSchema = z.enum(["DRAFT", "UNVERIFIED", "VERIFIED"]);
export type LisProfileStatus = z.infer<typeof lisProfileStatusSchema>;

export const lisDeviceConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  profileVersion: z.number().int().positive(),
  profileJson: z.unknown(),
  sendMode: lisSendModeSchema,
  hostQueryEnabled: z.boolean().default(false),
  templateKey: z.string().optional(),
  templateVersion: z.string().optional(),
  profileStatus: lisProfileStatusSchema.optional(),
  codeMap: z
    .array(
      z.object({
        deviceCode: z.string(),
        analyteCode: z.string(),
        serviceCode: z.string().optional(),
        unitFactor: z.number().optional(),
        unitOffset: z.number().optional(),
        orderable: z.boolean().default(true),
      }),
    )
    .default([]),
});

export const lisConfigSchema = z.object({
  configVersion: z.string(),
  retentionDays: z
    .object({
      sent: z.number().int().positive().default(30),
      raw: z.number().int().positive().default(30),
      audit: z.number().int().positive().default(90),
    })
    .partial()
    .optional(),
  devices: z.array(lisDeviceConfigSchema).default([]),
  /** Connector capabilities advertised to agents (e.g. match.labOrderId). */
  capabilities: z.array(z.string()).default([]),
  connector: z
    .object({
      id: z.string(),
      name: z.string(),
    })
    .optional(),
});
export type LisConfig = z.infer<typeof lisConfigSchema>;

export const lisHeartbeatRequestSchema = z.object({
  appVersion: z.string().min(1).max(64),
  devices: z
    .array(
      z.object({
        id: z.string(),
        lastMessageAt: z.string().datetime({ offset: true }).optional(),
        state: z.string().optional(),
      }),
    )
    .default([]),
  queueDepth: z.number().int().nonnegative().default(0),
  printer: z
    .object({
      name: z.string().optional(),
      language: z.enum(["TSPL", "ZPL", "ESCPOS"]).optional(),
      state: z.string().optional(),
    })
    .optional(),
});
export type LisHeartbeatRequest = z.infer<typeof lisHeartbeatRequestSchema>;

export const lisHeartbeatResponseSchema = z.object({
  serverTime: z.string(),
  configVersion: z.string(),
  commands: z.array(z.object({ type: z.string(), payload: z.unknown().optional() })).default([]),
});
export type LisHeartbeatResponse = z.infer<typeof lisHeartbeatResponseSchema>;

export const lisWorklistTestSchema = z.object({
  analyteCode: z.string(),
  serviceCode: z.string().optional(),
  deviceCodes: z.record(z.string(), z.string()).default({}),
});

/** Worklist item intentionally omits patient full name (PII minimization). */
export const lisWorklistItemSchema = z.object({
  specimenId: z.string(),
  barcode: z.string().regex(/^\d{10}$/),
  containerType: z.string(),
  containerLabel: z.string().nullish(),
  collectedAt: z.string().nullish(),
  labOrderId: z.string(),
  orderStatus: z.string(),
  patient: z.object({
    ref: z.string(),
    sex: z.string().nullish(),
    birthYear: z.number().int().nullish(),
  }),
  tests: z.array(lisWorklistTestSchema).default([]),
  updatedAt: z.string(),
  deleted: z.boolean().default(false),
});
export type LisWorklistItem = z.infer<typeof lisWorklistItemSchema>;

export const lisWorklistDeltaSchema = z.object({
  items: z.array(lisWorklistItemSchema),
  serverTime: z.string(),
});
export type LisWorklistDelta = z.infer<typeof lisWorklistDeltaSchema>;

export const lisPrintJobSchema = z.object({
  id: z.string(),
  payloadBase64: z.string().min(1),
  language: z.enum(["TSPL", "ZPL", "ESCPOS"]).default("TSPL"),
  copies: z.number().int().positive().default(1),
  specimen: z.object({
    barcode: z.string(),
    containerLabel: z.string().optional(),
  }),
});
export type LisPrintJob = z.infer<typeof lisPrintJobSchema>;

export const lisPrintJobAckSchema = z.object({
  status: z.enum(["PRINTED", "FAILED"]),
  error: z.string().max(500).optional(),
});
export type LisPrintJobAck = z.infer<typeof lisPrintJobAckSchema>;

export const lisResultLineSchema = z.object({
  deviceCode: z.string(),
  analyteCode: z.string().optional(),
  value: z.string(),
  unit: z.string().optional(),
  refMin: z.string().optional(),
  refMax: z.string().optional(),
  flag: z.string().optional(),
  deviceFlags: z.array(z.string()).default([]),
});

export const lisResultSetRequestSchema = z.object({
  idempotencyKey: z.string().min(16).max(128),
  deviceId: z.string().min(1),
  profileVersion: z.number().int().positive().optional(),
  kind: z.enum(["patient", "qc", "calibration"]).default("patient"),
  barcode: z.string().optional(),
  deviceSampleId: z.string().optional(),
  /** ERA patient ref code P-000001 when matching without specimen barcode. */
  patientRefCode: z
    .string()
    .regex(/^P-\d{6}$/)
    .optional(),
  observedAt: z.string().optional(),
  receivedAt: z.string(),
  match: z
    .object({
      specimenId: z.string().optional(),
      labOrderId: z.string().optional(),
      method: z.enum(["BARCODE", "MANUAL", "PATIENT_REF"]),
    })
    .optional(),
  lines: z.array(lisResultLineSchema).min(1),
  rules: z
    .array(z.object({ rule: z.string(), outcome: z.enum(["PASS", "HOLD", "REJECT"]) }))
    .default([]),
  approval: z
    .object({
      userId: z.string(),
      method: z.enum(["PIN", "PASSWORD"]),
      at: z.string(),
      verifiedOffline: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  sendMode: lisSendModeSchema.optional(),
  raw: z
    .object({
      sha256: z.string(),
      protocol: z.string(),
      includeRaw: z.boolean().default(false),
    })
    .optional(),
});
export type LisResultSetRequest = z.infer<typeof lisResultSetRequestSchema>;

export const lisResultSetResponseSchema = z.object({
  state: lisResultSetStateSchema,
  specimenId: z.string().nullish(),
  labOrderId: z.string().nullish(),
  orderStatus: z.string().nullish(),
  hasCritical: z.boolean().default(false),
  duplicate: z.boolean().default(false),
  heldReason: z.string().nullish(),
});
export type LisResultSetResponse = z.infer<typeof lisResultSetResponseSchema>;

export const lisStaffVerifyRequestSchema = z.object({
  staffLogin: z.string().trim().min(1).max(128),
  pin: z.string().regex(/^\d{4,8}$/),
});
export type LisStaffVerifyRequest = z.infer<typeof lisStaffVerifyRequestSchema>;

export const lisStaffVerifyResponseSchema = z.object({
  userId: z.string(),
  displayName: z.string().optional(),
  permissions: z.array(z.string()).default([]),
  verifiedOffline: z.boolean().default(false),
});
export type LisStaffVerifyResponse = z.infer<typeof lisStaffVerifyResponseSchema>;

export const lisProfileSuggestionRequestSchema = z.object({
  deviceId: z.string().optional(),
  draft: z.record(z.string(), z.unknown()),
  note: z.string().max(500).optional(),
});
export type LisProfileSuggestionRequest = z.infer<typeof lisProfileSuggestionRequestSchema>;

export const lisUpdateManifestSchema = z.object({
  version: z.string(),
  url: z.string().url(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
  ed25519Signature: z.string().min(1),
  minVersion: z.string().optional(),
});
export type LisUpdateManifest = z.infer<typeof lisUpdateManifestSchema>;
