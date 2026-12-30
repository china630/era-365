import { connect as connectNet, type Socket } from "net";
import { STAFF_SESSION_REVOCATION_REDIS_TIMEOUT_MS } from "@era/contracts";

function encodeResp(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    out += `$${Buffer.byteLength(arg)}\r\n${arg}\r\n`;
  }
  return out;
}

export type RedisCommandOutcome =
  | { ok: true; value: string | null }
  | { ok: false };

export async function redisCommand(
  redisUrl: string,
  args: string[],
  timeoutMs = STAFF_SESSION_REVOCATION_REDIS_TIMEOUT_MS,
): Promise<RedisCommandOutcome> {
  let parsed: URL;
  try {
    parsed = new URL(redisUrl);
  } catch {
    return { ok: false };
  }
  const port = Number(parsed.port || 6379);
  const host = parsed.hostname;
  const setup: string[] = [];
  if (parsed.password) {
    const password = decodeURIComponent(parsed.password);
    const user = parsed.username ? decodeURIComponent(parsed.username) : "";
    setup.push(user ? encodeResp(["AUTH", user, password]) : encodeResp(["AUTH", password]));
  }
  const db = parsed.pathname.replace(/^\//, "");
  if (db && db !== "0") setup.push(encodeResp(["SELECT", db]));
  setup.push(encodeResp(args));
  const payload = setup.join("");
  const expectedReplies = setup.length;

  return new Promise((resolve) => {
    let socket: Socket | undefined;
    let buf = "";
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (outcome: RedisCommandOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve(outcome);
    };
    timer = setTimeout(() => finish({ ok: false }), timeoutMs);
    try {
      socket = connectNet({ host, port });
    } catch {
      finish({ ok: false });
      return;
    }
    socket.on("error", () => finish({ ok: false }));
    socket.on("close", () => finish({ ok: false }));
    socket.on("end", () => finish({ ok: false }));
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      if (!buf.endsWith("\r\n")) return;
      const lines = buf.split("\r\n").filter((line) => line.length > 0);
      const replies = lines.filter(
        (line) =>
          line.startsWith("+") ||
          line.startsWith(":") ||
          line.startsWith("$") ||
          line.startsWith("-"),
      );
      if (replies.some((line) => line.startsWith("-"))) {
        finish({ ok: false });
        return;
      }
      const bulkIdx = lines.findIndex((line) => line.startsWith("$") && line !== "$-1");
      if (bulkIdx >= 0) {
        const len = Number(lines[bulkIdx]!.slice(1).trim());
        const valueLine = lines[bulkIdx + 1];
        if (Number.isFinite(len) && valueLine != null && valueLine.length === len) {
          finish({ ok: true, value: valueLine });
          return;
        }
      }
      if (replies.length >= expectedReplies) {
        const last = replies[replies.length - 1]!;
        if (last.startsWith("+")) finish({ ok: true, value: last.slice(1).trim() });
        else if (last.startsWith(":")) finish({ ok: true, value: last.slice(1).trim() });
        else if (last === "$-1") finish({ ok: true, value: null });
        else finish({ ok: false });
      }
    });
    socket.on("connect", () => {
      socket?.write(payload);
    });
  });
}

export async function redisTtlSec(redisUrl: string, key: string): Promise<number | null> {
  const reply = await redisCommand(redisUrl, ["TTL", key]);
  if (!reply.ok || reply.value == null) return null;
  const ttl = Number(reply.value);
  return Number.isFinite(ttl) && ttl > 0 ? ttl : null;
}

export async function redisSetEx(
  redisUrl: string,
  key: string,
  value: string,
  ttlSec: number,
): Promise<boolean> {
  const ttl = Math.max(1, Math.floor(ttlSec));
  const reply = await redisCommand(redisUrl, ["SET", key, value, "EX", String(ttl)]);
  return reply.ok && reply.value === "OK";
}

export async function redisGet(
  redisUrl: string,
  key: string,
): Promise<RedisCommandOutcome> {
  return redisCommand(redisUrl, ["GET", key]);
}