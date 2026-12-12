import { Inject, Injectable, Logger, Optional } from "@nestjs/common";

export type GeminiCompleteInput = {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  fallback: string;
  json?: boolean;
};

export type GeminiCompleteResult = {
  text: string;
  source: "gemini" | "fallback";
};

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/**
 * Optional Nest token for tests. Absent in the app graph, so the client uses
 * global `fetch`. Without `@Inject`, `emitDecoratorMetadata` records `Function`
 * and Nest refuses to boot (`UnknownDependenciesException`).
 */
export const SUPPORT_GEMINI_FETCH = Symbol("SUPPORT_GEMINI_FETCH");

const defaultFetch: FetchLike = (url, init) => fetch(url, init);

const MODEL_NAME = /^[a-zA-Z0-9._-]{3,80}$/;

function extractText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || !candidates[0] || typeof candidates[0] !== "object") return "";
  const parts = (candidates[0] as { content?: { parts?: unknown } }).content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((part) => (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
      ? (part as { text: string }).text
      : ""))
    .join("")
    .trim();
}

/**
 * HTTPS Gemini client. Same call shape as the finance council client:
 * system instruction, one user turn, one retry. A missing key or a failed
 * call returns the deterministic fallback and does not throw.
 * The key is sent as a header and is never written to the log.
 */
@Injectable()
export class SupportGeminiClient {
  private readonly log = new Logger(SupportGeminiClient.name);
  private readonly fetchImpl: FetchLike;

  constructor(
    @Optional()
    @Inject(SUPPORT_GEMINI_FETCH)
    fetchImpl?: FetchLike,
  ) {
    this.fetchImpl = fetchImpl ?? defaultFetch;
  }

  async complete(input: GeminiCompleteInput): Promise<GeminiCompleteResult> {
    const apiKey = input.apiKey.trim();
    if (!apiKey || !MODEL_NAME.test(input.model)) {
      return { text: input.fallback, source: "fallback" };
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(input.model)}:generateContent`;
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: input.system }] },
      contents: [{ role: "user", parts: [{ text: input.user }] }],
      generationConfig: {
        temperature: 0.2,
        ...(input.json ? { responseMimeType: "application/json" } : {}),
      },
    });
    let lastMessage = "empty";
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await this.fetchImpl(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body,
        });
        if (!response.ok) {
          lastMessage = `http ${"status" in response ? String((response as { status?: number }).status ?? "") : "error"}`;
          continue;
        }
        const text = extractText(await response.json());
        if (text) return { text, source: "gemini" };
        lastMessage = "empty";
      } catch (err) {
        lastMessage = err instanceof Error ? err.message : "request failed";
      }
    }
    this.log.warn(`Gemini support call failed (${lastMessage}); using fallback`);
    return { text: input.fallback, source: "fallback" };
  }
}
