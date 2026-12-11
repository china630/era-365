import type { PaymentMethod } from '@prisma/client';

export type OtaRoomStay = {
  otaRoomCode: string;
  otaRateCode?: string;
  checkInDate?: string;
  checkOutDate?: string;
  adults?: number;
  children?: number;
  totalAmount?: number;
};

export type OtaReservationPayload = {
  externalReservationId: string;
  event: 'create' | 'modify' | 'cancel';
  channelCode: string;
  guest: {
    externalGuestId?: string;
    fullName: string;
    email?: string;
    phone?: string;
  };
  checkInDate: string;
  checkOutDate: string;
  otaRoomCode: string;
  otaRateCode?: string;
  adults?: number;
  children?: number;
  totalAmount?: number;
  currency?: string;
  paymentMethod?: PaymentMethod;
  /** Channex revision id when the webhook had one. Missing is allowed on ingest. */
  revisionId?: string;
  /** ISO timestamp of the revision. Used to drop out-of-order updates. */
  revisionAt?: string;
  /** Every room on the OTA payload. Empty means the header room is the only stay. */
  rooms?: OtaRoomStay[];
};

export type AvailabilityPushRow = {
  date: string;
  channelCode?: string;
  otaRoomCode: string;
  /** OTA rate plan code from ChannelRateMapping (ARI — not room-only). */
  otaRateCode?: string;
  ratePlanCode?: string;
  available: number;
  price?: number;
  /** ChannelStopSell for the room type, or rate-level stop sell on the cell. */
  stopSell?: boolean;
  minStayArrival?: number | null;
  minStayThrough?: number | null;
  maxStay?: number | null;
  closedToArrival?: boolean;
  closedToDeparture?: boolean;
};

export type SyncResult = {
  ok: boolean;
  pushed?: number;
  message?: string;
  errors?: string[];
};

export interface ChannelAdapter {
  readonly code: string;
  pullReservations?(_since: Date): Promise<OtaReservationPayload[]>;
  pushAvailability(_rows: AvailabilityPushRow[]): Promise<SyncResult>;
  ackReservation?(_externalId: string): Promise<void>;
}
