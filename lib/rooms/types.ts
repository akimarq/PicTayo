import type { CaptureMode, CountdownSec } from "@/lib/capture/constants";

export type RoomSettings = {
  mode: CaptureMode;
  countdownSec: CountdownSec;
  backgroundId: string;
  frameId: string;
  mirror: boolean;
};

export type RoomPhase = "lobby" | "connected" | "shooting" | "review";

export type IceCandidatePayload = {
  candidate: string | null;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
};

export type SignalBlob = {
  offer?: RTCSessionDescriptionInit | null;
  answer?: RTCSessionDescriptionInit | null;
  hostIce: IceCandidatePayload[];
  guestIce: IceCandidatePayload[];
};

export type ShutterState = {
  fireAt: number;
  shotIndex: number;
  roundId: string;
} | null;

export type RoomDocument = {
  code: string;
  hostToken: string;
  guestToken: string | null;
  settings: RoomSettings;
  phase: RoomPhase;
  hostLastSeen: Date;
  guestLastSeen: Date | null;
  expiresAt: Date;
  signal: SignalBlob;
  shutter: ShutterState;
  createdAt: Date;
};

export type PublicRoom = {
  code: string;
  settings: RoomSettings;
  phase: RoomPhase;
  hostPresent: boolean;
  guestPresent: boolean;
  guestJoined: boolean;
  shutter: ShutterState;
  serverNow: number;
};

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  mode: "auto",
  countdownSec: 3,
  backgroundId: "teal",
  frameId: "classic",
  mirror: true,
};

export const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const PRESENCE_STALE_MS = 8000;
