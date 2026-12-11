import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SystemConfigService } from "../system-config/system-config.service";
import { CHANNELS_LIVE_CONFIG_KEY, CHAT_MODEL_DEFAULT, SYNTHESIS_MODEL_DEFAULT } from "./support.types";

type EnvelopeModule = {
  decryptManagedSecret: (payload: string, name: string, key: Buffer) => string;
  loadMasterKey: () => Buffer;
};

const MODEL_NAME = /^[a-zA-Z0-9._-]{3,80}$/;

async function loadEnvelope(): Promise<EnvelopeModule | null> {
  const candidates = [
    join(__dirname, "../../../../../packages/satellite-kit/dist/secrets/envelope.js"),
    join(process.cwd(), "packages/satellite-kit/dist/secrets/envelope.js"),
    join(process.cwd(), "../../../packages/satellite-kit/dist/secrets/envelope.js"),
  ];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    try {
      const mod = (await import(pathToFileURL(file).href)) as EnvelopeModule;
      if (typeof mod.decryptManagedSecret === "function" && typeof mod.loadMasterKey === "function") {
        return mod;
      }
    } catch {
      /* try the next path */
    }
  }
  return null;
}

/**
 * Optional support secrets. Not part of MANAGED_SECRET_NAMES, so a missing
 * row does not fail process boot. Production does not read process env.
 */
@Injectable()
export class SupportSecretReader {
  private readonly log = new Logger(SupportSecretReader.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
  ) {}

  async read(name: string, allowSystemConfig: boolean): Promise<string> {
    const fromDb = await this.readManaged(name);
    if (fromDb) return fromDb;
    if ((process.env.NODE_ENV ?? "").trim().toLowerCase() !== "production") {
      const fromEnv = process.env[name]?.trim() ?? "";
      if (fromEnv) return fromEnv;
    }
    if (!allowSystemConfig) return "";
    const raw = await this.config.getJson(name);
    if (typeof raw === "string" && raw.trim() && !raw.trim().startsWith("v1.")) {
      return raw.trim();
    }
    return "";
  }

  async modelName(kind: "chat" | "synthesis"): Promise<string> {
    const key = kind === "chat" ? "support.gemini.chat_model" : "support.gemini.synthesis_model";
    const fallback = kind === "chat" ? CHAT_MODEL_DEFAULT : SYNTHESIS_MODEL_DEFAULT;
    const raw = await this.config.getJson(key);
    const value = typeof raw === "string"
      ? raw.trim()
      : raw && typeof raw === "object" && typeof (raw as { model?: unknown }).model === "string"
        ? (raw as { model: string }).model.trim()
        : "";
    return MODEL_NAME.test(value) ? value : fallback;
  }

  async channelsLive(): Promise<boolean> {
    const raw = await this.config.getJson(CHANNELS_LIVE_CONFIG_KEY);
    return raw === true || raw === "true";
  }

  private async readManaged(name: string): Promise<string> {
    try {
      const row = await this.prisma.eraManagedSecret.findUnique({
        where: { name },
        select: { ciphertext: true },
      });
      if (!row?.ciphertext) return "";
      const envelope = await loadEnvelope();
      if (!envelope) return "";
      const key = envelope.loadMasterKey();
      const plain = envelope.decryptManagedSecret(row.ciphertext, name, key).trim();
      return plain;
    } catch {
      this.log.warn(`support secret ${name} could not be read`);
      return "";
    }
  }
}
