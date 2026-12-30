/** Lifted from nest/generated/import__entity.ts. Domain body unchanged. */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { getImportAdapter } from "@/lib/import/adapters";
import { runImport, runImportBuffers, runFilelessImport } from "@/lib/import/run-import";
import {
  enterRetailStaff,
  nestHeader,
  retailNestSession,
  readNestForm,
  runWithRetailTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class ImportEntityController {
  @Post("api/import/:entity")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterRetailStaff(httpReq, httpRes))) return;
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    try {
      const session = await retailNestSession(httpReq);
      await runWithRetailTenant(session, async () => {
        const { entity } = httpReq.params;
        const adapter = getImportAdapter(entity);
        if (!adapter) {
          sendJson(httpRes, { error: `Unknown import entity: ${entity}` }, 404);
          return;
        }

        const dryRun = requestUrl.searchParams.get("dryRun") === "1";

        if (adapter.fileless) {
          const result = await runFilelessImport(adapter, dryRun);
          sendJson(httpRes, result);
          return;
        }

        const contentType = nestHeader(httpReq, "content-type") ?? "";

        if (contentType.includes("multipart/form-data")) {
          const form = await readNestForm(httpReq);
          const files = form.getAll("file").filter((f): f is File => f instanceof File);
          if (!files.length) {
            sendJson(httpRes, { error: "Missing file field" }, 400);
            return;
          }
          const buffers = await Promise.all(
            files.map(async (f) => Buffer.from(await f.arrayBuffer())),
          );
          const result = await runImportBuffers(adapter, buffers, dryRun);
          sendJson(httpRes, result);
          return;
        }

        const body = httpReq.body as { fileBase64?: string };
        if (!body.fileBase64) {
          sendJson(httpRes, { error: "Missing fileBase64" }, 400);
          return;
        }
        const result = await runImport(adapter, Buffer.from(body.fileBase64, "base64"), dryRun);
        sendJson(httpRes, result);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}