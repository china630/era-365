import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { hotelNestSession, runWithStaffTenantIfPresent, nestHeader, readNestForm } from "../../bridge";
import { getImportAdapter } from '@/lib/import/adapters';
import { assertHotelImportAccess } from '@/lib/import/auth';
import { runImport, runImportBuffers, runFilelessImport } from '@/lib/import/run-import';
import { recordHotelAudit } from '@/lib/satellite-audit';


@Controller()
export class ImportEntityController {
  @Post("api/import/:entity")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    const { entity } = httpReq.params;
    const adapter = getImportAdapter(entity);
    if (!adapter) {
      throw new HttpException({ error: `Unknown import entity: ${entity}` }, 404);
    }

    const access = await assertHotelImportAccess(await hotelNestSession(httpReq));

    const url = requestUrl;
    const dryRun = url.searchParams.get('dryRun') === '1';

    if (adapter.fileless) {
      const result = await runFilelessImport(adapter, dryRun);
      if (!dryRun) {
        await recordHotelAudit(
          { userId: access.userId, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
          'ImportRun',
          entity,
          'IMPORT_FILELESS',
          { via: access.via, ...result },
        );
      }
      return result;
    }

    const contentType = nestHeader(httpReq, 'content-type') ?? '';

    if (contentType.includes('multipart/form-data')) {
      const form = await readNestForm(httpReq);
      const files = form.getAll('file').filter((f): f is File => f instanceof File);
      if (!files.length) {
        throw new HttpException({ error: 'Missing file field' }, 400);
      }
      const buffers = await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())));
      const result = await runImportBuffers(adapter, buffers, dryRun);
      if (!dryRun) {
        await recordHotelAudit(
          { userId: access.userId, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
          'ImportRun',
          entity,
          'IMPORT_UPLOAD',
          { via: access.via, files: files.map((f) => f.name), ...result },
        );
      }
      return result;
    } else {
      const body = ((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body)) as { fileBase64?: string };
      if (!body.fileBase64) {
        throw new HttpException({ error: 'Missing fileBase64' }, 400);
      }
      const result = await runImport(adapter, Buffer.from(body.fileBase64, 'base64'), dryRun);
      if (!dryRun) {
        await recordHotelAudit(
          { userId: access.userId, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
          'ImportRun',
          entity,
          'IMPORT_UPLOAD',
          { via: access.via, ...result },
        );
      }
      return result;
    }
    });
  }
}
