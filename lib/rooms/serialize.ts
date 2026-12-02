import {
  PRESENCE_STALE_MS,
  type PublicRoom,
  type RoomDocument,
} from "./types";

export function toPublicRoom(doc: RoomDocument, now = Date.now()): PublicRoom {
  const hostPresent =
    now - new Date(doc.hostLastSeen).getTime() < PRESENCE_STALE_MS;
  const guestPresent = Boolean(
    doc.guestLastSeen &&
      now - new Date(doc.guestLastSeen).getTime() < PRESENCE_STALE_MS,
  );

  return {
    code: doc.code,
    settings: doc.settings,
    phase: doc.phase,
    hostPresent,
    guestPresent,
    guestJoined: Boolean(doc.guestToken),
    shutter: doc.shutter,
    serverNow: now,
  };
}
