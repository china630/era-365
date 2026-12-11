import { OpenApiError } from './errors';

/** Partner scopes. `reservations:write` is accepted on a key and has no v1 write route yet. */
export const OPEN_API_SCOPES = [
  'rooms:read',
  'buildings:read',
  'reservations:read',
  'reservations:write',
  'availability:read',
  'guests:read',
  'keycards:read',
  'keycards:write',
  'webhooks:manage',
] as const;

export type OpenApiScope = (typeof OPEN_API_SCOPES)[number];

export const HOTEL_WEBHOOK_EVENTS = [
  'reservation.created',
  'reservation.updated',
  'reservation.cancelled',
  'reservation.checked_in',
  'reservation.checked_out',
  'reservation.room_changed',
  'room.status_changed',
  'building.status_changed',
  'webhook.test',
] as const;

export type HotelWebhookEvent = (typeof HOTEL_WEBHOOK_EVENTS)[number];

export function isOpenApiScope(value: string): value is OpenApiScope {
  return (OPEN_API_SCOPES as readonly string[]).includes(value);
}

export function isHotelWebhookEvent(value: string): value is HotelWebhookEvent {
  return (HOTEL_WEBHOOK_EVENTS as readonly string[]).includes(value);
}

export function assertScopes(scopes: string[]): OpenApiScope[] {
  if (scopes.length === 0) {
    throw new OpenApiError(400, 'OPEN_API_SCOPES', 'At least one scope is required');
  }
  const unique = [...new Set(scopes)];
  for (const scope of unique) {
    if (!isOpenApiScope(scope)) {
      throw new OpenApiError(400, 'OPEN_API_SCOPE', 'Unknown scope');
    }
  }
  return unique.filter(isOpenApiScope);
}

export function assertEvents(events: string[]): HotelWebhookEvent[] {
  if (events.length === 0) {
    throw new OpenApiError(400, 'OPEN_API_EVENTS', 'At least one event is required');
  }
  const unique = [...new Set(events)];
  for (const event of unique) {
    if (!isHotelWebhookEvent(event)) {
      throw new OpenApiError(400, 'OPEN_API_EVENT', 'Unknown event');
    }
  }
  return unique.filter(isHotelWebhookEvent);
}

/** Lock bridges use this hint. Check-in issues a card; checkout and cancel revoke it; a room move recodes it. */
export function keycardActionFor(event: HotelWebhookEvent): 'ISSUE' | 'REVOKE' | 'RECODE' | null {
  if (event === 'reservation.checked_in') return 'ISSUE';
  if (event === 'reservation.checked_out' || event === 'reservation.cancelled') return 'REVOKE';
  if (event === 'reservation.room_changed') return 'RECODE';
  return null;
}
