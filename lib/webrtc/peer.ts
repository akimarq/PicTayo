export const STUN_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
];

export type ShutterMessage = {
  type: "shutter";
  fireAt: number;
  shotIndex: number;
  roundId: string;
};

export type PeerMessage = ShutterMessage | { type: "ping" } | { type: "hangup" };

export function createPeerConnection(): RTCPeerConnection {
  return new RTCPeerConnection({ iceServers: STUN_SERVERS });
}

export function parsePeerMessage(raw: string): PeerMessage | null {
  try {
    const data = JSON.parse(raw) as PeerMessage;
    if (!data || typeof data !== "object" || !("type" in data)) return null;
    return data;
  } catch {
    return null;
  }
}
