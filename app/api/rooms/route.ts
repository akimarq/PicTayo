import { NextResponse } from "next/server";
import { generateRoomCode, generateToken } from "@/lib/rooms/codes";
import { getRoomsCollection } from "@/lib/db";
import {
  DEFAULT_ROOM_SETTINGS,
  ROOM_TTL_MS,
  type RoomDocument,
} from "@/lib/rooms/types";

export const runtime = "nodejs";

export async function POST() {
  try {
    const col = await getRoomsCollection();
    const now = new Date();
    let code = generateRoomCode();
    for (let i = 0; i < 5; i++) {
      const existing = await col.findOne({ code });
      if (!existing) break;
      code = generateRoomCode();
    }

    const hostToken = generateToken();
    const doc: RoomDocument = {
      code,
      hostToken,
      guestToken: null,
      settings: { ...DEFAULT_ROOM_SETTINGS },
      phase: "lobby",
      hostLastSeen: now,
      guestLastSeen: null,
      expiresAt: new Date(now.getTime() + ROOM_TTL_MS),
      signal: { offer: null, answer: null, hostIce: [], guestIce: [] },
      shutter: null,
      createdAt: now,
    };

    await col.insertOne(doc);

    return NextResponse.json({
      code,
      hostToken,
      settings: doc.settings,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create room";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
