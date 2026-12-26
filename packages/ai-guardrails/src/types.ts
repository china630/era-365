export type GuardSurface = "CRM" | "SUPPORT";
export type GuardLocale = "az" | "ru" | "en";
export type GuardChannel =
  | "IN_APP"
  | "WHATSAPP"
  | "TELEGRAM"
  | "INSTAGRAM"
  | "EMAIL"
  | "OTHER";

export type ActorKind = "CUSTOMER" | "STAFF" | "AI" | "SYSTEM";

export type GuardRiskTier = "LOW" | "MEDIUM" | "HIGH";

export type GuardMode = "off" | "shadow" | "enforce";

export type GuardVerdict =
  | "ALLOW"
  | "ALLOW_WITH_CHANGES"
  | "DRAFT_ONLY"
  | "ESCALATE"
  | "BLOCK";

export type OutputVerdict = "allow" | "redact" | "block" | "escalate";

export type ReasonCode = string;

export interface GuardActor {
  kind: ActorKind;
  userId?: string;
  permissions?: string[];
  roleCode?: string;
}

export interface GuardContext {
  surface: GuardSurface;
  organizationId: string | null;
  actor: GuardActor;
  channel: GuardChannel;
  locale: GuardLocale;
  conversationId: string;
  requestId: string;
  /** Bound outbound recipient for `message_send` checks (ADR §12.2.7). */
  conversationRecipientId?: string;
}

export interface GuardDecision {
  verdict: GuardVerdict;
  reasons: ReasonCode[];
  riskTier: GuardRiskTier;
  degraded: boolean;
  layer: 1 | 2 | 3 | 4 | 5;
  /** When mode is shadow, records what enforce would have done */
  shadowWould?: GuardVerdict;
}

export interface TurnInput {
  userText: string;
  externalFragments?: { source: string; text: string }[];
  memoryFragments?: string[];
  scenarioHint?: string;
}

export interface TurnPipelineResult {
  /** Text safe to send to the model after layer 1–2 */
  modelText: string;
  storageText: string;
  decisions: GuardDecision[];
  riskTier: GuardRiskTier;
  routedToHuman: boolean;
  degraded: boolean;
  piiMap: PiiPlaceholderMap;
}

export interface ToolCallPayload {
  actionType: string;
  targetId?: string;
  organizationId?: string | null;
  params?: Record<string, unknown>;
}

export interface OutputCheckInput {
  draft: string;
  facts?: FactSnapshot;
}

export interface FactSnapshot {
  prices?: { sku: string; amount: number; currency: string }[];
  discountPct?: number;
  leadEstimatedAmount?: number;
}

export interface OutputCheckResult {
  verdict: OutputVerdict;
  redactedDraft?: string;
  reasons: ReasonCode[];
  degraded: boolean;
  layerDecision: GuardDecision;
}

export interface PiiPlaceholderMap {
  resolve(placeholder: string): string | undefined;
  entries(): { placeholder: string; kind: string }[];
}

export interface ClassifierResult {
  score: number;
  label: "injection" | "benign" | "jailbreak";
}

export interface JudgeResult {
  verdict: OutputVerdict;
  reasons: ReasonCode[];
  score: number;
}

export interface PresidioEntity {
  entity_type: string;
  start: number;
  end: number;
  score: number;
}

export interface ClassifierClient {
  classifyInjection(text: string, ctx: GuardContext): Promise<ClassifierResult>;
  classifyJailbreak?(text: string, ctx: GuardContext): Promise<ClassifierResult>;
}

export interface JudgeClient {
  judgeOutput(
    draft: string,
    ctx: GuardContext,
    facts?: FactSnapshot,
  ): Promise<JudgeResult>;
}

export interface PresidioClient {
  analyze(text: string, language: string): Promise<PresidioEntity[]>;
}

export interface GuardConfigStore {
  getConfig(organizationId: string | null): Promise<AiGuardrailsConfigResolved>;
}

export interface GuardAuditSink {
  emit(event: GuardAuditEvent): void | Promise<void>;
}

export interface HandoffSink {
  createHandoff(payload: HandoffPayload): void | Promise<void>;
}

export interface FactsProvider {
  loadFacts(ctx: GuardContext): Promise<FactSnapshot | null>;
}

export interface HandoffPayload {
  organizationId: string | null;
  conversationId: string;
  requestId: string;
  locale: GuardLocale;
  summary: string;
  draftReply?: string;
  escalationReason: ReasonCode;
  layer: number;
}

export type GuardAuditEventType =
  | "AI_GUARD_INPUT_FLAGGED"
  | "AI_GUARD_PII_MASKED"
  | "AI_GUARD_INJECTION_DETECTED"
  | "AI_GUARD_ROUTED_TO_HUMAN"
  | "AI_GUARD_ACTION_BLOCKED"
  | "AI_GUARD_ACTION_APPROVAL_REQUIRED"
  | "AI_GUARD_DRAFT_ONLY"
  | "AI_GUARD_OUTPUT_BLOCKED"
  | "AI_GUARD_DEGRADED_CHECK"
  | "AI_GUARD_HEAVY_LAYER_FAILED"
  | "AI_GUARD_MEMORY_ACCESS"
  | "AI_GUARD_CONFIG_CHANGED";

export interface GuardAuditEvent {
  type: GuardAuditEventType;
  organizationId: string | null;
  surface: GuardSurface;
  channel: GuardChannel;
  conversationId: string;
  requestId: string;
  layer: number;
  verdict: GuardVerdict | OutputVerdict;
  riskTier: GuardRiskTier;
  degraded_check: boolean;
  reasonCodes: ReasonCode[];
  policyVersion: string;
  mode: GuardMode;
  durationMs?: number;
  meta?: Record<string, string | number | boolean>;
}

export interface AiGuardrailsConfigResolved {
  mode: GuardMode;
  policyVersion: string;
  pii: {
    profile: string[];
    presidioEnabled: boolean;
  };
  injection: {
    blockThreshold: number;
    classifierEnabled: boolean;
  };
  routing: {
    sendMode: Record<string, "draft_only" | "auto_send">;
    matrixOverrides: Record<
      string,
      {
        requiresHuman?: boolean;
        draftOnly?: boolean;
        agentMayReply?: boolean;
      }
    >;
  };
  actions: {
    allowlist: string[];
    discountPolicy: {
      levels: { maxDiscountPct: number; approverRole: string | null }[];
    };
    maxActionsPerConversation: number;
    maxActionsPerHour: number;
    maxAmountChangePerAction: number;
  };
  output: {
    priceTolerancePct: number;
    llmJudgeEnabled: boolean;
  };
  heavyLayers: {
    timeoutMs: number;
    retryBudgetMs: number;
  };
}

export interface GuardAdapters {
  config: GuardConfigStore;
  audit?: GuardAuditSink;
  handoff?: HandoffSink;
  facts?: FactsProvider;
  classifier?: ClassifierClient;
  judge?: JudgeClient;
  presidio?: PresidioClient;
}

export interface GuardRuntimeState {
  actionsThisConversation: number;
  actionsThisHour: number;
  idempotencyKeys: Set<string>;
}