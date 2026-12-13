import { doorTypeNeedsSettlement, type ClassSettlement } from '@/lib/room-move-settlement';
import type { RoomMoveReason } from '@/lib/services/room-move-door.service';

/**
 * A category change blanks the room picker. That blank is not "unassign".
 * An explicit "—" sets the flag off, so an empty pending id still clears the door.
 */
export function pendingRoomForCardSave(input: {
  serverRoomId: string;
  pendingRoomId: string;
  pickerBlankedByCategory: boolean;
}): string {
  if (input.pickerBlankedByCategory && input.pendingRoomId === '') return input.serverRoomId;
  return input.pendingRoomId;
}

export type CardRoomMoveChoice = {
  reason?: RoomMoveReason;
  settlement?: ClassSettlement;
};

export type CardRoomMovePatch = {
  /** Pending door differs from the room last loaded from the server. */
  doorChanged: boolean;
  askReason: boolean;
  askSettlement: boolean;
  /** Ask who pays / why before the PATCH. */
  openModal: boolean;
  /**
   * This request already carried a class answer.
   * A repeat ROOM_TYPE_SETTLEMENT_REQUIRED is an error, not another dialog.
   */
  settlementAlreadySent: boolean;
  fields: {
    roomId?: string | null;
    settlement?: ClassSettlement;
    moveReasonCode?: RoomMoveReason;
  };
};

/**
 * Card save room change. The baseline is the room id from the server (`data.roomId`),
 * not a local copy that a category change may have cleared.
 * A confirmed dialog always attaches settlement, and for an in-house stay the reason,
 * whenever the PATCH sends a new room id.
 */
export function cardRoomMovePatch(input: {
  isCreate: boolean;
  serverRoomId: string;
  pendingRoomId: string;
  status?: string | null;
  chargedRoomTypeId: string;
  givenRoomTypeId: string;
  doorRoomTypeId?: string | null;
  choice?: CardRoomMoveChoice;
}): CardRoomMovePatch {
  const pending = input.pendingRoomId;
  const serverRoomId = input.serverRoomId;
  const doorChanged = !input.isCreate && pending !== '' && pending !== serverRoomId;
  const clearingRoom = !input.isCreate && pending === '' && serverRoomId !== '';
  const askSettlement = doorTypeNeedsSettlement(
    input.chargedRoomTypeId,
    input.givenRoomTypeId,
    input.doorRoomTypeId,
  );
  const askReason = input.status === 'IN_HOUSE' && doorChanged;
  const fields: CardRoomMovePatch['fields'] = {};
  if (doorChanged) fields.roomId = pending;
  else if (clearingRoom) fields.roomId = null;
  if (doorChanged && input.choice?.settlement) fields.settlement = input.choice.settlement;
  if (doorChanged && input.status === 'IN_HOUSE' && input.choice?.reason) {
    fields.moveReasonCode = input.choice.reason;
  }
  return {
    doorChanged,
    askReason,
    askSettlement,
    openModal: doorChanged && (askReason || askSettlement) && !input.choice,
    settlementAlreadySent: doorChanged && Boolean(input.choice?.settlement),
    fields,
  };
}
