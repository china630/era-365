/**
 * Call a Nest `register(http)` handler the way the old Next route tests called POST/GET.
 * Route modules now live under nest/generated.
 */
type Register = (http: Record<string, (route: string, fn: Function) => void>) => void;

function matchRoute(template: string, pathname: string): Record<string, string> | null {
  const t = template.split("/").filter(Boolean);
  const p = pathname.split("/").filter(Boolean);
  if (t.length !== p.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < t.length; i++) {
    if (t[i].startsWith(":")) params[t[i].slice(1)] = decodeURIComponent(p[i]);
    else if (t[i] !== p[i]) return null;
  }
  return params;
}

export async function invokeRegistered(register: Register, request: Request) {
  const handlers: { method: string; route: string; fn: Function }[] = [];
  const http: Record<string, (route: string, fn: Function) => void> = {};
  for (const method of ["get", "post", "put", "patch", "delete"]) {
    http[method] = (route, fn) => handlers.push({ method, route, fn });
  }
  register(http);
  const url = new URL(request.url);
  const method = request.method.toLowerCase();
  const hit = handlers.find((h) => h.method === method && matchRoute(h.route, url.pathname));
  if (!hit) {
    throw new Error(`no nest handler for ${request.method} ${url.pathname}`);
  }
  const params = matchRoute(hit.route, url.pathname) ?? {};
  let body: unknown = undefined;
  const text = await request.clone().text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  const headerMap: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headerMap[key.toLowerCase()] = value;
  });
  let statusCode = 200;
  let payload: unknown = undefined;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(value: unknown) {
      payload = value;
      return this;
    },
    send(value: unknown) {
      payload = value;
      return this;
    },
    setHeader() {
      return this;
    },
    header() {
      return this;
    },
  };
  const req = {
    method: request.method,
    url: `${url.pathname}${url.search}`,
    originalUrl: `${url.pathname}${url.search}`,
    params,
    query: Object.fromEntries(url.searchParams.entries()),
    body,
    headers: headerMap,
    get(name: string) {
      return headerMap[name.toLowerCase()];
    },
  };
  await hit.fn(req, res);
  return {
    status: statusCode,
    json: async () => payload,
  };
}
