"use client";

export async function cpAdminFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  const p = path.startsWith("/") ? path.slice(1) : path;
  return fetch(`/api/cp-admin/${p}`, {
    ...init,
    headers,
    credentials: "include",
  });
}