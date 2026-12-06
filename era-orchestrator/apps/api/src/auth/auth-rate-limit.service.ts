import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash } from "node:crypto";
import Redis from "ioredis";
import { PrismaService } from "../prisma/prisma.service";
import {
  AUTH_RATE_LIMIT,
  AUTH_RATE_LIMIT_WINDOW_MS,
  AUTH_RATE_LIMIT_WINDOW_SEC,
  type AuthRateLimitKind,
} from "./auth-rate-limit.constants";

type MemoryEntry = { count: number; expiresAt: number };

export type AuthRateLimitIdentity = {
  kind: AuthRateLimitKind;
  email?: string | null;
  /** Refresh token or set-password token when email is absent. */
  tokenOrEmail?: string | null;
  ip: string;
};

/**
 * Failed-attempt counters for public login / refresh / set-password.
 * Redis when available; in-memory Map fallback (single process).
 */
@Injectable()
export class AuthRateLimitService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthRateLimitService.name);
  private readonly redis: Redis;
  private redisReady = false;
  private readonly memory = new Map<string, MemoryEntry>();

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const url = config.get<string>("REDIS_URL", "redis://127.0.0.1:6379");
    this.redis = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    this.redis.on("error", (err) => {
      this.redisReady = false;
      this.logger.warn(
        `auth rate limit redis: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
      this.redisReady = true;
      this.logger.log("Redis connected for auth rate limits");
    } catch (err) {
      this.redisReady = false;
      this.logger.warn(
        `Auth rate limit using in-memory fallback: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }

  /** Entity id for AUTH_LOGIN_THROTTLED — never the raw email. */
  static emailEntityId(email: string): string {
    return createHash("sha256")
      .update(email.trim().toLowerCase())
      .digest("hex")
      .slice(0, 16);
  }

  static normalizeEmail(raw: unknown): string {
    return String(raw ?? "")
      .trim()
      .toLowerCase();
  }

  static clientIpFromRequest(req: {
    ip?: string;
    headers?: Record<string, string | string[] | undefined>;
    socket?: { remoteAddress?: string };
  }): string {
    if (typeof req.ip === "string" && req.ip.trim()) {
      return req.ip.trim();
    }
    const xff = req.headers?.["x-forwarded-for"];
    const first = String(Array.isArray(xff) ? xff[0] : (xff ?? ""))
      .split(",")[0]
      ?.trim();
    if (first) return first;
    return req.socket?.remoteAddress?.trim() || "unknown";
  }

  /** Increment failed-attempt counters after 401 from the handler. */
  async recordFailure(identity: AuthRateLimitIdentity): Promise<void> {
    const checks = this.limitKeys(identity);
    let worstRetryAfter = 0;
    let blocked = false;
    let blockedKey: string | null = null;

    for (const check of checks) {
      const { count, ttlSec } = await this.incr(check.key);
      if (count > check.limit) {
        blocked = true;
        blockedKey = check.key;
        worstRetryAfter = Math.max(worstRetryAfter, Math.max(1, ttlSec));
      }
    }

    if (blocked && blockedKey) {
      await this.writeThrottledAudit(identity, blockedKey);
      // Next request will 429; this failure response stays 401 so timing/body match.
      void worstRetryAfter;
    }
  }

  /**
   * Successful login/set-password clears email+IP (or token+IP) pair counter only —
   * not the bare IP counter.
   */
  async clearPairOnSuccess(identity: AuthRateLimitIdentity): Promise<void> {
    const pairKey = this.pairKey(identity);
    if (pairKey) await this.del(pairKey);
  }

  /** Test helper: wipe in-memory store (and best-effort Redis keys for a prefix). */
  async resetForTests(): Promise<void> {
    this.memory.clear();
  }

  /** Expose backend mode for tests. */
  usingRedis(): boolean {
    return this.redisReady;
  }

  /** Force memory path (tests). */
  forceMemoryFallbackForTests(): void {
    this.redisReady = false;
  }

  private limitKeys(
    identity: AuthRateLimitIdentity,
  ): Array<{ key: string; limit: number }> {
    const ip = identity.ip || "unknown";
    if (identity.kind === "set-password") {
      const id = this.identityHash(identity);
      const out: Array<{ key: string; limit: number }> = [
        {
          key: `authrl:v1:setpwd:ip:${ip}`,
          limit: AUTH_RATE_LIMIT.setPassword.ip,
        },
      ];
      if (id) {
        out.push({
          key: `authrl:v1:setpwd:id:${id}`,
          limit: AUTH_RATE_LIMIT.setPassword.tokenOrEmail,
        });
      }
      return out;
    }

    // login + refresh share login thresholds
    const emailHash = this.emailHash(identity);
    const out: Array<{ key: string; limit: number }> = [
      {
        key: `authrl:v1:login:ip:${ip}`,
        limit: AUTH_RATE_LIMIT.login.ip,
      },
    ];
    if (emailHash) {
      out.push({
        key: `authrl:v1:login:e:${emailHash}`,
        limit: AUTH_RATE_LIMIT.login.email,
      });
      out.push({
        key: `authrl:v1:login:eip:${emailHash}:${ip}`,
        limit: AUTH_RATE_LIMIT.login.emailIp,
      });
    }
    return out;
  }

  private pairKey(identity: AuthRateLimitIdentity): string | null {
    const ip = identity.ip || "unknown";
    if (identity.kind === "set-password") {
      const id = this.identityHash(identity);
      return id ? `authrl:v1:setpwd:id:${id}` : null;
    }
    const emailHash = this.emailHash(identity);
    return emailHash ? `authrl:v1:login:eip:${emailHash}:${ip}` : null;
  }

  private emailHash(identity: AuthRateLimitIdentity): string | null {
    const email = AuthRateLimitService.normalizeEmail(identity.email);
    if (email) return AuthRateLimitService.emailEntityId(email);
    const token = String(identity.tokenOrEmail ?? "").trim();
    if (!token) return null;
    return createHash("sha256").update(token).digest("hex").slice(0, 16);
  }

  private identityHash(identity: AuthRateLimitIdentity): string | null {
    const email = AuthRateLimitService.normalizeEmail(identity.email);
    if (email) return AuthRateLimitService.emailEntityId(email);
    const token = String(identity.tokenOrEmail ?? "").trim();
    if (!token) return null;
    return createHash("sha256").update(token).digest("hex").slice(0, 16);
  }

  private tooManyRequests(_retryAfterSec: number): HttpException {
    return new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: "Too many attempts. Try again later.",
        error: "Too Many Requests",
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** Attach Retry-After on the response object when available. */
  attachRetryAfter(
    res: { setHeader?(name: string, value: string | number): void } | undefined,
    retryAfterSec: number,
  ): void {
    res?.setHeader?.("Retry-After", String(Math.max(1, Math.ceil(retryAfterSec))));
  }

  async assertAllowedWithHeaders(
    identity: AuthRateLimitIdentity,
    res?: { setHeader?(name: string, value: string | number): void },
  ): Promise<void> {
    const checks = this.limitKeys(identity);
    let worstRetryAfter = 0;
    let blockedKey: string | null = null;

    for (const check of checks) {
      const { count, ttlSec } = await this.peek(check.key);
      if (count >= check.limit) {
        blockedKey = check.key;
        worstRetryAfter = Math.max(worstRetryAfter, Math.max(1, ttlSec));
      }
    }

    if (blockedKey) {
      this.attachRetryAfter(res, worstRetryAfter);
      await this.writeThrottledAudit(identity, blockedKey);
      throw this.tooManyRequests(worstRetryAfter);
    }
  }

  private async writeThrottledAudit(
    identity: AuthRateLimitIdentity,
    blockedKey: string,
  ): Promise<void> {
    const auditGateKey = `authrl:v1:audit:${blockedKey}`;
    const { count } = await this.incr(auditGateKey);
    if (count > 1) return;

    const email = AuthRateLimitService.normalizeEmail(identity.email);
    const entityId = email
      ? AuthRateLimitService.emailEntityId(email)
      : createHash("sha256")
          .update(String(identity.tokenOrEmail ?? identity.ip))
          .digest("hex")
          .slice(0, 16);

    try {
      await this.prisma.auditLog.create({
        data: {
          organizationId: null,
          userId: null,
          entityType: "Auth",
          entityId,
          action: "AUTH_LOGIN_THROTTLED",
          clientIp: identity.ip || null,
          newValues: {
            kind: identity.kind,
            // Never store email or password — only hashed entity id above.
          },
        },
      });
    } catch (err) {
      this.logger.warn(
        `AUTH_LOGIN_THROTTLED audit failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private async peek(key: string): Promise<{ count: number; ttlSec: number }> {
    if (this.redisReady) {
      try {
        const [countRaw, ttl] = await Promise.all([
          this.redis.get(key),
          this.redis.ttl(key),
        ]);
        return {
          count: countRaw ? Number(countRaw) : 0,
          ttlSec: ttl > 0 ? ttl : AUTH_RATE_LIMIT_WINDOW_SEC,
        };
      } catch {
        this.redisReady = false;
      }
    }
    this.purgeExpiredMemory();
    const entry = this.memory.get(key);
    if (!entry || entry.expiresAt <= Date.now()) {
      return { count: 0, ttlSec: AUTH_RATE_LIMIT_WINDOW_SEC };
    }
    return {
      count: entry.count,
      ttlSec: Math.max(1, Math.ceil((entry.expiresAt - Date.now()) / 1000)),
    };
  }

  private async incr(key: string): Promise<{ count: number; ttlSec: number }> {
    if (this.redisReady) {
      try {
        const count = await this.redis.incr(key);
        let ttl = await this.redis.ttl(key);
        if (ttl < 0) {
          await this.redis.expire(key, AUTH_RATE_LIMIT_WINDOW_SEC);
          ttl = AUTH_RATE_LIMIT_WINDOW_SEC;
        }
        return { count, ttlSec: ttl };
      } catch {
        this.redisReady = false;
      }
    }
    this.purgeExpiredMemory();
    const now = Date.now();
    const existing = this.memory.get(key);
    if (!existing || existing.expiresAt <= now) {
      this.memory.set(key, {
        count: 1,
        expiresAt: now + AUTH_RATE_LIMIT_WINDOW_MS,
      });
      return { count: 1, ttlSec: AUTH_RATE_LIMIT_WINDOW_SEC };
    }
    existing.count += 1;
    this.memory.set(key, existing);
    return {
      count: existing.count,
      ttlSec: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
    };
  }

  private async del(key: string): Promise<void> {
    this.memory.delete(key);
    if (this.redisReady) {
      try {
        await this.redis.del(key);
      } catch {
        this.redisReady = false;
      }
    }
  }

  private purgeExpiredMemory(): void {
    const now = Date.now();
    for (const [k, v] of this.memory) {
      if (v.expiresAt <= now) this.memory.delete(k);
    }
  }
}
