import { cardRoomMovePatch, pendingRoomForCardSave } from '@/lib/card-room-move-patch';

const STWN = 'type-stwn';
const JSUIT = 'type-jsuit';
const ROOM_403 = 'room-403';
const ROOM_411 = 'room-411';

/** Charged STWN, given JSUIT, door 411 is JSUIT. The given type does not skip the question. */
function crossClass(status: 'CONFIRMED' | 'IN_HOUSE', choice?: { reason?: 'GUEST_REFUSED' | 'DID_NOT_OCCUPY' | 'HOTEL'; settlement?: 'HOTEL' }) {
  return cardRoomMovePatch({
    isCreate: false,
    serverRoomId: ROOM_403,
    pendingRoomId: ROOM_411,
    status,
    chargedRoomTypeId: STWN,
    givenRoomTypeId: JSUIT,
    doorRoomTypeId: JSUIT,
    choice,
  });
}

describe('card room move patch (403 STWN → 411 JSUIT)', () => {
  it('asks once for a CONFIRMED cross-class move before any PATCH', () => {
    const first = crossClass('CONFIRMED');
    expect(first.openModal).toBe(true);
    expect(first.askSettlement).toBe(true);
    expect(first.askReason).toBe(false);
    expect(first.fields.settlement).toBeUndefined();
    expect(first.settlementAlreadySent).toBe(false);
  });

  it('CONFIRMED confirm sends one PATCH with HOTEL settlement and does not ask again', () => {
    const sent = crossClass('CONFIRMED', { settlement: 'HOTEL' });
    expect(sent.openModal).toBe(false);
    expect(sent.fields).toEqual({ roomId: ROOM_411, settlement: 'HOTEL' });
    expect(sent.settlementAlreadySent).toBe(true);
  });

  it('IN_HOUSE confirm sends settlement and the move reason, and does not ask again', () => {
    const sent = crossClass('IN_HOUSE', { settlement: 'HOTEL', reason: 'GUEST_REFUSED' });
    expect(sent.openModal).toBe(false);
    expect(sent.askReason).toBe(true);
    expect(sent.fields).toEqual({
      roomId: ROOM_411,
      settlement: 'HOTEL',
      moveReasonCode: 'GUEST_REFUSED',
    });
    expect(sent.settlementAlreadySent).toBe(true);
  });

  it('a category-blanked picker is not an unassign; an explicit empty pick is', () => {
    expect(
      pendingRoomForCardSave({
        serverRoomId: ROOM_403,
        pendingRoomId: '',
        pickerBlankedByCategory: true,
      }),
    ).toBe(ROOM_403);
    const kept = cardRoomMovePatch({
      isCreate: false,
      serverRoomId: ROOM_403,
      pendingRoomId: ROOM_403,
      status: 'CONFIRMED',
      chargedRoomTypeId: STWN,
      givenRoomTypeId: JSUIT,
      doorRoomTypeId: STWN,
    });
    expect(kept.doorChanged).toBe(false);
    expect(kept.fields.roomId).toBeUndefined();

    const cleared = cardRoomMovePatch({
      isCreate: false,
      serverRoomId: ROOM_403,
      pendingRoomId: pendingRoomForCardSave({
        serverRoomId: ROOM_403,
        pendingRoomId: '',
        pickerBlankedByCategory: false,
      }),
      status: 'CONFIRMED',
      chargedRoomTypeId: STWN,
      givenRoomTypeId: STWN,
      doorRoomTypeId: null,
    });
    expect(cleared.fields.roomId).toBeNull();
  });

  it('still attaches the answer when the local room id was cleared and only the server room remains', () => {
    const sent = cardRoomMovePatch({
      isCreate: false,
      serverRoomId: ROOM_403,
      pendingRoomId: ROOM_411,
      status: 'CONFIRMED',
      chargedRoomTypeId: STWN,
      givenRoomTypeId: JSUIT,
      doorRoomTypeId: JSUIT,
      choice: { settlement: 'HOTEL' },
    });
    expect(sent.doorChanged).toBe(true);
    expect(sent.fields.settlement).toBe('HOTEL');
    expect(sent.fields.roomId).toBe(ROOM_411);
  });
});
