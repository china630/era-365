#!/usr/bin/env node
/**
 * Cursor beforeShellExecution — block destructive / prod-risk commands.
 * ERA Ecosystem + acceptance-kit (aligns with era-no-emergency-reset / legal-entities backup).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function readInput() {
  try {
    const raw = readFileSync(0, "utf8");
    if (!raw.trim()) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

const PROTECTED_REFS = new Set(["dev", "master", "main"]);

/** True when a `git push` command names dev/master/main as a destination, or deletes/mirrors refs. */
export function pushTouchesProtectedRef(command) {
  const cmd = String(command || "");
  if (/--(delete|mirror|force|force-with-lease)\b|\s-f\b|\s-d\b/.test(cmd)) return true;
  const after = cmd.split(/\bgit\s+push\b/i)[1] ?? "";
  for (const tok of after.split(/\s+/).filter((t) => t && !t.startsWith("-"))) {
    const dst = tok.includes(":") ? tok.split(":").pop() : tok;
    const name = String(dst).replace(/^\+/, "").replace(/^refs\/heads\//, "");
    if (PROTECTED_REFS.has(name)) return true;
  }
  return false;
}

/** Pure matcher used by unit tests. */
export function matchShellCommand(command, opts = {}) {
  const cmd = String(command || "");
  // Cloud agents (ERA_CLOUD_AGENT=1 baked into the image) run unattended: an "ask" has nobody to answer it.
  const cloud = opts.cloud ?? process.env.ERA_CLOUD_AGENT === "1";
  const maxWorkers = Number(opts.maxWorkers ?? process.env.ERA_CLOUD_MAX_WORKERS ?? 2) || 2;
  const localMax = Math.min(8, Number(opts.localMaxWorkers ?? process.env.ERA_MAX_WORKERS ?? 2) || 2);
  const lower = cmd.toLowerCase();

  /** @type {{ re: RegExp, permission: "deny" | "ask", reason: string, test?: (c: string) => boolean, cloud?: "allow" | "deny" }[]} */
  const rules = [
    // --- cloud-only hard stops (a human reviews and merges; agents never deliver or touch servers) ---
    {
      re: /\bgit\s+push\b/i,
      permission: "deny",
      reason: "Cloud agents push only their own branch and open a PR into dev. Never push dev/master/main, never delete or mirror refs.",
      test: (c) => cloud && pushTouchesProtectedRef(c),
    },
    {
      re: /\b(ssh|scp|rsync|sftp)\b|pull-dbs-from-droplet|deploy-droplet/i,
      permission: "deny",
      reason: "Cloud agents have no server access: no ssh/scp/rsync, no droplet scripts, no production data.",
      test: () => cloud,
    },
    {
      re: /\bgh\s+(pr\s+merge|workflow\s+run|secret|variable|repo\s+(edit|delete)|api)\b|era-ship(\.ps1)?\b.*-Publish(Dev|Master|Images|Deploy)/i,
      permission: "deny",
      reason: "Cloud agents do not merge, dispatch workflows, edit GitHub settings or run -Publish*. A human does.",
      test: () => cloud,
    },
    {
      re: /\bgit\s+push\b.*(--force|--force-with-lease|\s-f\b)/i,
      permission: "deny",
      reason: "Force-push blocked by project hooks. Ask the user explicitly if truly required.",
    },
    {
      re: /\bgit\s+reset\s+--hard\b/i,
      permission: "deny",
      reason: "git reset --hard is blocked (destroys working tree; see era-no-emergency-reset).",
    },
    {
      re: /\bgit\s+clean\s+(-[a-z]*f|[a-z]*fd)/i,
      permission: "deny",
      reason: "git clean -f is blocked without explicit user request.",
    },
    {
      re: /\bgit\s+stash\b/i,
      permission: "ask",
      reason:
        "git stash can hide unrelated work / wipe legal-entities state; confirm with the user before stashing.",
    },
    {
      re: /\bgit\s+checkout\s+(origin\/(dev|master)|origin\/dev)\s+--\s+/i,
      permission: "ask",
      reason:
        "Checkout of remote tree over a core path may discard domain work (era-no-emergency-reset). Confirm intent.",
    },
    {
      re: /\bgit\s+commit\b/i,
      permission: "ask",
      cloud: "allow",
      reason: "git commit requires explicit user request (or era-ship flow).",
      test: (c) => !/era-ship/i.test(c),
    },
    {
      re: /\bdocker\s+compose\b.*\b(up|build|run)\b/i,
      permission: "ask",
      cloud: "deny",
      reason: "Docker compose up/build/run — confirm (16 GB PC; prefer scoped local tests). Cloud phase 1 has no Docker.",
    },
    {
      re: /\bdocker\s+run\b/i,
      permission: "ask",
      cloud: "deny",
      reason: "docker run — confirm before starting containers on this PC. Cloud phase 1 has no Docker.",
    },
    {
      re: /\bprisma\s+migrate\s+reset\b/i,
      permission: "deny",
      reason: "prisma migrate reset is denied. Use create-only migrations.",
    },
    {
      re: /\bprisma\s+db\s+push\b/i,
      permission: "deny",
      reason: "prisma db push is denied. Use migrate dev --create-only.",
    },
    {
      re: /\bprisma\s+migrate\s+dev\b/i,
      permission: "deny",
      reason: "prisma migrate dev without --create-only is denied.",
      test: (c) => !/--create-only\b/i.test(c),
    },
    {
      re: /\b(rm\s+-rf|remove-item\s+-recurse)\b.*(\.git\b|deploy[/\\].*prod|\.env\b|ERA-BACKUP)/i,
      permission: "deny",
      reason: "Recursive delete of critical paths is blocked.",
    },
    {
      re: /\b(drop\s+(database|table)|truncate\s+table)\b/i,
      permission: "deny",
      reason: "Destructive SQL is blocked. Use SELECT-only lab credentials.",
    },
    {
      re: /docker\s+compose\b.*docker-compose\.[^\s]*prod[^\s]*.*(\bdown\b|\brm\b).*(-v|--volumes)/i,
      permission: "ask",
      reason: "Prod compose with volume wipe — confirm with user.",
    },
    {
      re: /\b(curl|wget|Invoke-WebRequest)\b.+\b(raw\.githubusercontent|api\.openai|api\.anthropic|telemetry)\b/i,
      permission: "ask",
      reason: "Outbound fetch may violate air-gap / secret policy; confirm intent.",
    },
    {
      re: /\b(jest|npm\s+test|npm\s+run\s+test)\b/i,
      permission: "ask",
      reason: "Test runners must keep maxWorkers <= 2 locally unless ERA_MAX_WORKERS is set (jest.base.cjs reads it).",
      test: (c) => {
        const m = /--maxWorkers(?:=|\s+)(\d+)/i.exec(c);
        if (m && Number(m[1]) > (cloud ? maxWorkers : localMax)) return true;
        if (/--runInBand\s*=\s*false/i.test(c)) return true;
        return false;
      },
    },
  ];

  for (const rule of rules) {
    if (!(rule.re.test(cmd) || rule.re.test(lower))) continue;
    if (rule.test && !rule.test(cmd)) continue;
    if (cloud) {
      if (rule.cloud === "allow") continue;
      const permission = rule.cloud ?? (rule.permission === "ask" ? "deny" : rule.permission);
      const reason = permission !== rule.permission ? `${rule.reason} (cloud: nobody can confirm; stop and report it in the PR)` : rule.reason;
      return { permission, reason };
    }
    return { permission: rule.permission, reason: rule.reason };
  }
  return { permission: "allow", reason: "" };
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const input = readInput();
  const command = String(input.command || input.tool_input?.command || "");
  const matched = matchShellCommand(command);

  if (matched.permission !== "allow") {
    process.stdout.write(
      JSON.stringify({
        permission: matched.permission,
        user_message: matched.reason,
        agent_message: matched.reason,
      })
    );
    process.exit(0);
  }

  process.stdout.write(JSON.stringify({ permission: "allow" }));
  process.exit(0);
}
