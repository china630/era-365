import { Inject, Injectable } from "@nestjs/common";
import { resolveOutboundMode, type OutboundMode } from "./support-webhook";
import type { SupportChannel } from "./support.types";

export type OutboundDelivery = {
  mode: OutboundMode;
  delivered: boolean;
};

/**
 * Channel reply adapter. In-app delivery is the stored message.
 * WhatsApp and Telegram stay unconfigured without a credential and mock
 * until the live flag is on. The default sender does not call a provider.
 */
export interface SupportChannelSender {
  send(input: { channel: SupportChannel; externalThreadId: string; body: string; credential: string }): Promise<boolean>;
}

/** Interface parameters erase to `Object`. Nest resolves this token instead. */
export const SUPPORT_CHANNEL_SENDER = Symbol("SUPPORT_CHANNEL_SENDER");

@Injectable()
export class ScaffoldChannelSender implements SupportChannelSender {
  async send(): Promise<boolean> {
    return false;
  }
}

@Injectable()
export class SupportOutbound {
  constructor(
    @Inject(SUPPORT_CHANNEL_SENDER) private readonly sender: SupportChannelSender,
  ) {}

  async deliver(input: {
    channel: SupportChannel;
    externalThreadId: string | null;
    body: string;
    credential: string;
    live: boolean;
  }): Promise<OutboundDelivery> {
    const mode = resolveOutboundMode({
      channel: input.channel,
      hasCredential: input.credential.trim().length > 0,
      live: input.live,
    });
    if (mode === "in_app") return { mode, delivered: true };
    if (mode === "unconfigured") return { mode, delivered: false };
    if (mode === "mock") return { mode, delivered: false };
    if (!input.externalThreadId) return { mode: "unconfigured", delivered: false };
    const delivered = await this.sender.send({
      channel: input.channel,
      externalThreadId: input.externalThreadId,
      body: input.body,
      credential: input.credential,
    });
    return { mode: delivered ? "live" : "mock", delivered };
  }
}
