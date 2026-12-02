"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createPeerConnection,
  parsePeerMessage,
  type ShutterMessage,
} from "./peer";

type Role = "host" | "guest";

type Options = {
  code: string;
  token: string;
  role: Role;
  localStream: MediaStream | null;
  enabled: boolean;
  onShutter?: (msg: ShutterMessage) => void;
};

export type PeerStatus =
  | "idle"
  | "signaling"
  | "connected"
  | "failed"
  | "disconnected";

export function useRoomPeer({
  code,
  token,
  role,
  localStream,
  enabled,
  onShutter,
}: Options) {
  const [status, setStatus] = useState<PeerStatus>("idle");
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const onShutterRef = useRef(onShutter);
  onShutterRef.current = onShutter;
  const seenHostIce = useRef(0);
  const seenGuestIce = useRef(0);
  const makingOffer = useRef(false);

  const sendShutter = useCallback((msg: ShutterMessage) => {
    const ch = channelRef.current;
    if (ch && ch.readyState === "open") {
      ch.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!enabled || !localStream || !token) return;

    let cancelled = false;
    const pc = createPeerConnection();
    pcRef.current = pc;
    setStatus("signaling");
    seenHostIce.current = 0;
    seenGuestIce.current = 0;

    localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      setRemoteStream(stream);
    };

    pc.onconnectionstatechange = () => {
      if (cancelled) return;
      if (pc.connectionState === "connected") setStatus("connected");
      else if (
        pc.connectionState === "failed" ||
        pc.connectionState === "disconnected"
      ) {
        setStatus(pc.connectionState === "failed" ? "failed" : "disconnected");
      }
    };

    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      void fetch(`/api/rooms/${code}/signal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          ice: {
            candidate: ev.candidate.candidate,
            sdpMid: ev.candidate.sdpMid,
            sdpMLineIndex: ev.candidate.sdpMLineIndex,
          },
        }),
      });
    };

    const wireChannel = (ch: RTCDataChannel) => {
      channelRef.current = ch;
      ch.onmessage = (ev) => {
        const msg = parsePeerMessage(String(ev.data));
        if (msg?.type === "shutter") onShutterRef.current?.(msg);
      };
    };

    if (role === "host") {
      const ch = pc.createDataChannel("shutter");
      wireChannel(ch);
    } else {
      pc.ondatachannel = (ev) => wireChannel(ev.channel);
    }

    async function postSignal(body: Record<string, unknown>) {
      await fetch(`/api/rooms/${code}/signal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...body }),
      });
    }

    async function bootstrap() {
      if (role === "host") {
        await postSignal({ clear: true });
        makingOffer.current = true;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await postSignal({ offer: pc.localDescription });
        makingOffer.current = false;
      }
    }

    void bootstrap();

    const poll = setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await fetch(
          `/api/rooms/${code}/signal?token=${encodeURIComponent(token)}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          signal: {
            offer?: RTCSessionDescriptionInit | null;
            answer?: RTCSessionDescriptionInit | null;
            hostIce: {
              candidate: string | null;
              sdpMid: string | null;
              sdpMLineIndex: number | null;
            }[];
            guestIce: {
              candidate: string | null;
              sdpMid: string | null;
              sdpMLineIndex: number | null;
            }[];
          };
        };
        const { signal } = data;

        if (role === "guest" && signal.offer && !pc.currentRemoteDescription) {
          await pc.setRemoteDescription(signal.offer);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await postSignal({ answer: pc.localDescription });
        }

        if (
          role === "host" &&
          signal.answer &&
          pc.signalingState === "have-local-offer"
        ) {
          await pc.setRemoteDescription(signal.answer);
        }

        const remoteIce =
          role === "host" ? signal.guestIce : signal.hostIce;
        const seen =
          role === "host" ? seenGuestIce : seenHostIce;
        for (let i = seen.current; i < remoteIce.length; i++) {
          const c = remoteIce[i];
          if (!c.candidate) continue;
          try {
            await pc.addIceCandidate({
              candidate: c.candidate,
              sdpMid: c.sdpMid,
              sdpMLineIndex: c.sdpMLineIndex,
            });
          } catch {
            // ignore stale candidates
          }
        }
        seen.current = remoteIce.length;
      } catch {
        // poll errors are transient
      }
    }, 500);

    return () => {
      cancelled = true;
      clearInterval(poll);
      channelRef.current?.close();
      pc.close();
      pcRef.current = null;
      setRemoteStream(null);
      setStatus("idle");
    };
  }, [enabled, localStream, code, token, role]);

  return { status, remoteStream, sendShutter };
}
