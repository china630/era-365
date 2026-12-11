import { Body, Controller, Get, Headers, Post, Query, Req, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { RawBodyRequest } from "@nestjs/common";
import type { Request, Response } from "express";
import { Public } from "../auth/decorators/public.decorator";
import { SupportService } from "./support.service";

@ApiTags("support-webhooks")
@Public()
@Controller("v1/support/webhooks")
export class SupportWebhooksController {
  constructor(private readonly support: SupportService) {}

  @Get("whatsapp")
  async verifyWhatsApp(
    @Query("hub.mode") mode: string | undefined,
    @Query("hub.verify_token") token: string | undefined,
    @Query("hub.challenge") challenge: string | undefined,
    @Res({ passthrough: false }) res: Response,
  ) {
    const result = await this.support.verifyWhatsApp(mode, token, challenge);
    if (result.status === "verified") {
      res.type("text/plain").send(result.challenge);
      return;
    }
    res.status(200).json(result);
  }

  @Post("whatsapp")
  whatsapp(
    @Req() req: RawBodyRequest<Request>,
    @Headers("x-hub-signature-256") signature: string | undefined,
    @Body() body: unknown,
  ) {
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(body ?? {}));
    return this.support.ingestWhatsApp(raw, signature, body);
  }

  @Post("telegram")
  telegram(
    @Headers("x-telegram-bot-api-secret-token") token: string | undefined,
    @Body() body: unknown,
  ) {
    return this.support.ingestTelegram(token, body);
  }
}
