import { NextResponse } from "next/server";
import { getRoomsCollection } from "@/lib/db";
import {
  type IceCandidatePayload,
  type RoomDocument,
  type SignalBlob,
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
    const url = new URL(req.url);
    const token = url.searchParams.get("token");
    const col = await getRoomsCollection();
    const doc = await col.findOne({ code: code.toUpperCase() });
    if (!doc) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    const role = roleFromToken(doc, token);
    if (!role) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json({
      signal: doc.signal,
      shutter: doc.shutter,
      serverNow: Date.now(),
      role,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Signal read failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { code } = await ctx.params;
    const body = (await req.json()) as {
      token?: string;
      offer?: RTCSessionDescriptionInit | null;
      answer?: RTCSessionDescriptionInit | null;
      ice?: IceCandidatePayload;
      clear?: boolean;
    };
    const col = await getRoomsCollection();
    const doc = await col.findOne({ code: code.toUpperCase() });
    if (!doc) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    const role = roleFromToken(doc, body.token ?? null);
    if (!role) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const signal: SignalBlob = {
      offer: doc.signal?.offer ?? null,
      answer: doc.signal?.answer ?? null,
      hostIce: [...(doc.signal?.hostIce ?? [])],
      guestIce: [...(doc.signal?.guestIce ?? [])],
    };

    if (body.clear) {
      signal.offer = null;
      signal.answer = null;
      signal.hostIce = [];
      signal.guestIce = [];
    }
    if (role === "host" && body.offer) {
      signal.offer = body.offer;
      signal.answer = null;
      signal.hostIce = [];
      signal.guestIce = [];
    }
    if (role === "guest" && body.answer) {
      signal.answer = body.answer;
    }
    if (body.ice) {
      if (role === "host") signal.hostIce.push(body.ice);
      else signal.guestIce.push(body.ice);
      // Cap ICE arrays so the doc stays tiny
      if (signal.hostIce.length > 40) signal.hostIce = signal.hostIce.slice(-40);
      if (signal.guestIce.length > 40) signal.guestIce = signal.guestIce.slice(-40);
    }

    await col.updateOne({ code: doc.code }, { $set: { signal } });
    return NextResponse.json({ ok: true, signal });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Signal write failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
