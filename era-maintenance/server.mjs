import http from "node:http";
import fs from "node:fs";

const STATE_PATH = process.env.MAINTENANCE_STATE_PATH ?? "/data/maintenance/state.json";
const PORT = Number(process.env.PORT ?? "8080");
const REFRESH_SEC = 30;

const DEFAULT_COPY = {
  az: "Texniki işlər aparılır. Bir az sonra yenidən cəhd edin.",
  ru: "Ведутся технические работы. Попробуйте позже.",
  en: "Maintenance in progress. Please try again shortly.",
};

function readState() {
  try {
    const raw = fs.readFileSync(STATE_PATH, "utf8");
    return JSON.parse(raw);
  } catch {
    return { message: DEFAULT_COPY, estimatedEndAt: null };
  }
}

function pickLocale(req) {
  const accept = (req.headers["accept-language"] ?? "").toLowerCase();
  if (accept.includes("az")) return "az";
  if (accept.includes("ru")) return "ru";
  return "en";
}

function htmlPage(state, locale) {
  const msg =
    state?.message?.[locale] ||
    state?.message?.en ||
    DEFAULT_COPY[locale] ||
    DEFAULT_COPY.en;
  const endAt = state?.estimatedEndAt;
  const endLine =
    endAt != null && String(endAt).trim() !== ""
      ? `<p class="eta" id="eta">${escapeHtml(String(endAt))}</p>`
      : "";
  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta http-equiv="refresh" content="${REFRESH_SEC}"/>
  <title>ERA 365</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; min-height: 100vh; display: grid; place-items: center; background: #EBEDF0; color: #34495E; }
    .card { max-width: 28rem; padding: 2rem; border-radius: 1rem; background: #fff; box-shadow: 0 8px 24px rgba(52,73,94,.12); text-align: center; }
    h1 { font-size: 1.25rem; margin: 0 0 1rem; }
    p { margin: .5rem 0; line-height: 1.5; }
    .eta { font-size: .875rem; color: #7F8C8D; }
  </style>
</head>
<body>
  <div class="card">
    <h1>ERA 365</h1>
    <p>${escapeHtml(msg)}</p>
    ${endLine}
  </div>
</body>
</html>`;
}

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function jsonBody(state, locale) {
  const message =
    state?.message?.[locale] ||
    state?.message?.en ||
    DEFAULT_COPY[locale] ||
    DEFAULT_COPY.en;
  return {
    code: "MAINTENANCE_MODE",
    message,
    estimatedEndAt: state?.estimatedEndAt ?? null,
  };
}

const server = http.createServer((req, res) => {
  const state = readState();
  const locale = pickLocale(req);
  const accept = req.headers.accept ?? "";
  const wantsJson =
    accept.includes("application/json") ||
    (req.url ?? "").startsWith("/api");

  const headers = {
    "Cache-Control": "no-store",
    "Retry-After": String(REFRESH_SEC),
  };

  if (wantsJson) {
    res.writeHead(503, {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(jsonBody(state, locale)));
    return;
  }

  res.writeHead(503, {
    ...headers,
    "Content-Type": "text/html; charset=utf-8",
  });
  res.end(htmlPage(state, locale));
});

server.listen(PORT, "0.0.0.0", () => {
  process.stdout.write(`era-maintenance listening on ${PORT}\n`);
});