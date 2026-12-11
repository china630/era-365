import { HOTEL_WEBHOOK_EVENTS, OPEN_API_SCOPES } from './catalogue';

/** Machine-readable contract for the hotel Open API and the webhook catalogue. */
export function hotelOpenApiDocument() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'ERA Hotel Open API',
      version: '1.0.0',
      description:
        'Versioned read API and signed webhooks for a property. Guest document numbers are not included. A lock bridge uses reservation.checked_in (ISSUE), reservation.checked_out and reservation.cancelled (REVOKE), and reservation.room_changed (RECODE), then posts the result to /api/open/v1/keycards/ack. Product OOD is inventory OOO.',
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer' },
        apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      },
      schemas: {
        WebhookEvent: {
          type: 'object',
          required: ['id', 'type', 'data'],
          properties: {
            id: { type: 'string' },
            type: { type: 'string', enum: [...HOTEL_WEBHOOK_EVENTS] },
            subjectId: { type: 'string' },
            data: { type: 'object' },
          },
        },
      },
    },
    security: [{ bearer: [] }, { apiKey: [] }],
    paths: {
      '/api/open/v1/buildings': {
        get: { summary: 'Buildings', 'x-scope': 'buildings:read' },
      },
      '/api/open/v1/rooms': {
        get: { summary: 'Rooms', 'x-scope': 'rooms:read' },
      },
      '/api/open/v1/availability': {
        get: { summary: 'Availability and rate restrictions', 'x-scope': 'availability:read' },
      },
      '/api/open/v1/reservations': {
        get: { summary: 'Reservations and in-house stays', 'x-scope': 'reservations:read' },
      },
      '/api/open/v1/reservations/{id}': {
        get: { summary: 'One reservation', 'x-scope': 'reservations:read' },
      },
      '/api/open/v1/keycards': {
        get: { summary: 'Keycard acknowledgements for a reservation', 'x-scope': 'keycards:read' },
      },
      '/api/open/v1/keycards/ack': {
        post: { summary: 'Lock-bridge acknowledgement', 'x-scope': 'keycards:write' },
      },
      '/api/open/v1/openapi.json': {
        get: { summary: 'This document. Any active key is enough.', 'x-scope': null },
      },
    },
    'x-scopes': [...OPEN_API_SCOPES],
    'x-webhook-events': [...HOTEL_WEBHOOK_EVENTS],
    'x-webhook-signature': {
      headers: ['X-ERA-Signature', 'X-ERA-Event', 'X-ERA-Delivery-Id', 'X-ERA-Timestamp'],
      algorithm: 'HMAC-SHA256',
      canonical: '${X-ERA-Timestamp}.${rawBody}',
      signature: 'sha256=<hex>',
    },
  };
}
