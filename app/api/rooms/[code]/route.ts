import { NextResponse } from "next/server";
import { getRoomsCollection } from "@/lib/db";
import { generateToken } from "@/lib/rooms/codes";
import { toPublicRoom } from "@/lib/rooms/serialize";
import {
  ROOM_TTL_MS,
  type RoomDocument,
  type RoomSettings,
} from "@/lib/rooms/types";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ code: string }> };

function roleFromToken(doc: RoomDocument, token: string | null) {
  if (!token) return null;
  if (token === doc.hostToken) return "host" as const;
  if (token === doc.guestToken) return "guest" as const;
  return null;
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { code } = await ctx.params;
    const col = await getRoomsCollection();
    const doc = await col.findOne({ code: code.toUpperCase() });
    if (!doc) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const url = new URL(req.url);
    const token = url.searchParams.get("token");
    const role = roleFromToken(doc, token);
    const now = new Date();

    if (role === "host") {
      await col.updateOne(
        { code: doc.code },
        {
          $set: {
            hostLastSeen: now,
            expiresAt: new Date(now.getTime() + ROOM_TTL_MS),
          },
        },
      );
      doc.hostLastSeen = now;
    } else if (role === "guest") {
      await col.updateOne(
        { code: doc.code },
        {
          $set: {
            guestLastSeen: now,
            expiresAt: new Date(now.getTime() + ROOM_TTL_MS),
          },
        },
      );
      doc.guestLastSeen = now;
    }

    return NextResponse.json({
      room: toPublicRoom(doc, now.getTime()),
      role,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to read room";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { code } = await ctx.params;
    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      token?: string;
    };
    const col = await getRoomsCollection();
    const doc = await col.findOne({ code: code.toUpperCase() });
    if (!doc) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const now = new Date();

    if (body.action === "join") {
      if (doc.guestToken) {
        // Rejoin with existing guest token
        if (body.token && body.token === doc.guestToken) {
          await col.updateOne(
            { code: doc.code },
            { $set: { guestLastSeen: now } },
          );
          return NextResponse.json({
            guestToken: doc.guestToken,
            room: toPublicRoom({ ...doc, guestLastSeen: now }, now.getTime()),
            role: "guest",
          });
        }
        // Host rejoining via create flow shouldn't hit join
        if (body.token && body.token === doc.hostToken) {
          return NextResponse.json({
            hostToken: doc.hostToken,
            room: toPublicRoom(doc, now.getTime()),
            role: "host",
          });
        }
        return NextResponse.json(
          { error: "This room already has two people." },
          { status: 409 },
        );
      }

      const guestToken = generateToken();
      await col.updateOne(
        { code: doc.code, guestToken: null },
        {
          $set: {
            guestToken,
            guestLastSeen: now,
            expiresAt: new Date(now.getTime() + ROOM_TTL_MS),
          },
        },
      );
      return NextResponse.json({
        guestToken,
        room: toPublicRoom(
          { ...doc, guestToken, guestLastSeen: now },
          now.getTime(),
        ),
        role: "guest",
      });
    }

    if (body.action === "heartbeat") {
      const role = roleFromToken(doc, body.token ?? null);
      if (!role) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const set =
        role === "host"
          ? { hostLastSeen: now, expiresAt: new Date(now.getTime() + ROOM_TTL_MS) }
          : { guestLastSeen: now, expiresAt: new Date(now.getTime() + ROOM_TTL_MS) };
      await col.updateOne({ code: doc.code }, { $set: set });
      const fresh = await col.findOne({ code: doc.code });
      if (!fresh) {
        return NextResponse.json({ error: "Room not found" }, { status: 404 });
      }
      return NextResponse.json({
        room: toPublicRoom(fresh, now.getTime()),
        role,
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update room";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { code } = await ctx.params;
    const body = (await req.json()) as {
      token?: string;
      settings?: Partial<RoomSettings>;
      phase?: RoomDocument["phase"];
      shutter?: RoomDocument["shutter"];
    };
    const col = await getRoomsCollection();
    const doc = await col.findOne({ code: code.toUpperCase() });
    if (!doc) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    if (!body.token || body.token !== doc.hostToken) {
      return NextResponse.json(
        { error: "Only the host can change settings." },
        { status: 403 },
      );
    }

    const nextSettings: RoomSettings = { ...doc.settings };
    if (body.settings) {
      if (body.settings.mode === "auto" || body.settings.mode === "manual") {
        nextSettings.mode = body.settings.mode;
      }
      if (
        body.settings.countdownSec === 3 ||
        body.settings.countdownSec === 5
      ) {
        nextSettings.countdownSec = body.settings.countdownSec;
      }
      if (typeof body.settings.backgroundId === "string") {
        nextSettings.backgroundId = body.settings.backgroundId;
      }
      if (typeof body.settings.frameId === "string") {
        nextSettings.frameId = body.settings.frameId;
      }
      if (typeof body.settings.mirror === "boolean") {
        nextSettings.mirror = body.settings.mirror;
      }
    }

    const now = new Date();
    const $set: Record<string, unknown> = {
      settings: nextSettings,
      hostLastSeen: now,
      expiresAt: new Date(now.getTime() + ROOM_TTL_MS),
    };
    if (body.phase) $set.phase = body.phase;
    if (body.shutter !== undefined) $set.shutter = body.shutter;

    await col.updateOne({ code: doc.code }, { $set });
    const fresh = await col.findOne({ code: doc.code });
    if (!fresh) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    return NextResponse.json({ room: toPublicRoom(fresh, now.getTime()) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to patch room";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
