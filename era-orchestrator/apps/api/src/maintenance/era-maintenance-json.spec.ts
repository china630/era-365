import { request as httpRequest } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";

describe("era-maintenance JSON 503", () => {
  let dir: string;
  let child: ReturnType<typeof spawn> | null = null;
  let port = 0;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "era-maint-srv-"));
    writeFileSync(
      join(dir, "state.json"),
      JSON.stringify({
        scopes: { global: true },
        message: { az: "az", ru: "ru", en: "API down" },
        estimatedEndAt: "2026-12-30T00:00:00.000Z",
      }),
    );
    port = 38000 + Math.floor(Math.random() * 1000);
    const serverDir = join(__dirname, "../../../../../era-maintenance");
    child = spawn("node", ["server.mjs"], {
      cwd: serverDir,
      env: {
        ...process.env,
        PORT: String(port),
        MAINTENANCE_STATE_PATH: join(dir, "state.json"),
      },
      stdio: "ignore",
    });
    await new Promise((r) => setTimeout(r, 400));
  });

  afterAll(() => {
    if (child?.pid) {
      process.kill(child.pid);
    }
    rmSync(dir, { recursive: true, force: true });
  });

  it("returns JSON MAINTENANCE_MODE with Retry-After", async () => {
    const body = await new Promise<string>((resolve, reject) => {
      const req = httpRequest(
        {
          hostname: "127.0.0.1",
          port,
          path: "/api/health",
          method: "GET",
          headers: { Accept: "application/json", "Accept-Language": "en" },
        },
        (res) => {
          expect(res.statusCode).toBe(503);
          expect(res.headers["retry-after"]).toBe("30");
          let raw = "";
          res.on("data", (c) => {
            raw += String(c);
          });
          res.on("end", () => resolve(raw));
        },
      );
      req.on("error", reject);
      req.end();
    });
    const parsed = JSON.parse(body) as { code: string; message: string };
    expect(parsed.code).toBe("MAINTENANCE_MODE");
    expect(parsed.message).toBe("API down");
  });
});