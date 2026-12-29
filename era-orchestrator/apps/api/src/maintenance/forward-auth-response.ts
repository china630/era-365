import type { Request, Response } from "express";
import { MAINTENANCE_JSON_ERROR_CODE } from "@era/contracts";

/** Invalid/expired bypass: show maintenance (503), not forwardAuth 401. */
export function sendMaintenanceForwardAuthDenied(
  req: Request,
  res: Response,
): void {
  const accept = String(req.headers.accept ?? "");
  const wantsJson =
    accept.includes("application/json") || req.path.startsWith("/api/");
  res.setHeader("Retry-After", "30");
  if (wantsJson) {
    res.status(503).json({
      code: MAINTENANCE_JSON_ERROR_CODE,
      message: "Maintenance mode",
    });
    return;
  }
  res
    .status(503)
    .type("text/html")
    .send(
      '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="30"><title>Maintenance</title></head><body><p>Maintenance mode</p></body></html>',
    );
}