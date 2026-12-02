"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoothControls } from "@/components/BoothControls";
import { StripPreview } from "@/components/StripPreview";
import { getBackground } from "@/lib/backgrounds";
import {
  CAPTURE_HEIGHT,
  CAPTURE_WIDTH,
  PREVIEW_PROCESS_WIDTH,
  SHOT_COUNT,
  type CaptureMode,
  type CountdownSec,
} from "@/lib/capture/constants";
import {
  composeStrip,
  downloadCanvasPng,
} from "@/lib/capture/composeStrip";
import { drawMirroredCover } from "@/lib/capture/crop";
import { useCaptureLoop } from "@/lib/capture/useCaptureLoop";
import { useWebcam } from "@/lib/capture/useWebcam";
import {
  drawDualComposite,
  ensureBackdropImage,
  type PersonLayer,
} from "@/lib/cutout/drawComposite";
import { useSelfieSegmentation } from "@/lib/cutout/useSelfieSegmentation";
import { computeClockOffset, serverNowFromOffset } from "@/lib/rooms/clock";
import type { PublicRoom, RoomSettings } from "@/lib/rooms/types";
import { theme } from "@/lib/theme";
import {
  useRoomPeer,
  type PeerStatus,
} from "@/lib/webrtc/useRoomPeer";
import type { ShutterMessage } from "@/lib/webrtc/peer";

type Props = {
  code: string;
};

function storageKey(code: string, role: "host" | "guest") {
  return `pictayo:${code}:${role}Token`;
}

export function RoomBooth({ code }: Props) {
  const upper = code.toUpperCase();
  const { videoRef, streamRef, status: camStatus, errorMessage, start: startCam } =
    useWebcam();
  const { status: segStatus, segmentVideo } = useSelfieSegmentation();
  const previewRef = useRef<HTMLCanvasElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const imageCache = useRef(new Map<string, HTMLImageElement>());
  const rafRef = useRef(0);

  const [role, setRole] = useState<"host" | "guest" | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [copyDone, setCopyDone] = useState(false);
  const [externalFireAt, setExternalFireAt] = useState<number | null>(null);
  const lastRoundRef = useRef<string | null>(null);

  const settings: RoomSettings = room?.settings ?? {
    mode: "auto",
    countdownSec: 3,
    backgroundId: "teal",
    frameId: "classic",
    mirror: true,
  };

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const segRef = useRef(segStatus);
  segRef.current = segStatus;

  // Join / claim role
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const hostTok = sessionStorage.getItem(storageKey(upper, "host"));
      const guestTok = sessionStorage.getItem(storageKey(upper, "guest"));

      if (hostTok) {
        const res = await fetch(
          `/api/rooms/${upper}?token=${encodeURIComponent(hostTok)}`,
        );
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setRole("host");
            setToken(hostTok);
            setRoom(data.room);
          }
          return;
        }
      }

      if (guestTok) {
        const res = await fetch(`/api/rooms/${upper}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "join", token: guestTok }),
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setRole("guest");
            setToken(data.guestToken ?? guestTok);
            setRoom(data.room);
          }
          return;
        }
      }

      // Fresh guest join
      const res = await fetch(`/api/rooms/${upper}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join" }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (!cancelled) setJoinError(data.error ?? "Could not join room");
        return;
      }
      if (data.role === "host") {
        sessionStorage.setItem(storageKey(upper, "host"), data.hostToken);
        if (!cancelled) {
          setRole("host");
          setToken(data.hostToken);
          setRoom(data.room);
        }
      } else {
        sessionStorage.setItem(storageKey(upper, "guest"), data.guestToken);
        if (!cancelled) {
          setRole("guest");
          setToken(data.guestToken);
          setRoom(data.room);
        }
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [upper]);

  // Poll room state + clock offset
  useEffect(() => {
    if (!token || !role) return;
    const id = setInterval(async () => {
      const send = Date.now();
      const res = await fetch(
        `/api/rooms/${upper}?token=${encodeURIComponent(token)}`,
      );
      const recv = Date.now();
      if (!res.ok) return;
      const data = await res.json();
      setRoom(data.room as PublicRoom);
      if (typeof data.room?.serverNow === "number") {
        setClockOffset(
          computeClockOffset(send, recv, data.room.serverNow as number),
        );
      }
      const shutter = data.room?.shutter as PublicRoom["shutter"];
      if (
        shutter &&
        shutter.roundId &&
        shutter.roundId !== lastRoundRef.current
      ) {
        lastRoundRef.current = shutter.roundId;
        const offset = computeClockOffset(
          send,
          recv,
          data.room.serverNow as number,
        );
        const serverNow = serverNowFromOffset(offset);
        const delay = shutter.fireAt - serverNow;
        setExternalFireAt(Date.now() + delay);
      }
    }, 500);
    return () => clearInterval(id);
  }, [token, role, upper]);

  const bothPresent = Boolean(room?.hostPresent && room?.guestPresent);
  const localStream = streamRef.current;
  const peerEnabled = Boolean(token && role && bothPresent && localStream);

  const onPeerShutter = useCallback((msg: ShutterMessage) => {
    if (msg.roundId === lastRoundRef.current) return;
    lastRoundRef.current = msg.roundId;
    const serverNow = serverNowFromOffset(clockOffset);
    const delay = msg.fireAt - serverNow;
    setExternalFireAt(Date.now() + delay);
  }, [clockOffset]);

  const { status: peerStatus, remoteStream, sendShutter } = useRoomPeer({
    code: upper,
    token: token ?? "",
    role: role ?? "guest",
    localStream: peerEnabled ? localStream : null,
    enabled: peerEnabled,
    onShutter: onPeerShutter,
  });

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el) return;
    el.srcObject = remoteStream;
    if (remoteStream) void el.play().catch(() => undefined);
  }, [remoteStream]);

  const buildPerson = useCallback(
    (video: HTMLVideoElement | null, mirror: boolean): PersonLayer | null => {
      if (!video || video.readyState < 2 || video.videoWidth === 0) return null;
      const mask = segRef.current === "ready" ? segmentVideo(video) : null;
      return {
        source: video,
        srcW: video.videoWidth,
        srcH: video.videoHeight,
        mask,
        mirror,
      };
    },
    [segmentVideo],
  );

  const grabFrame = useCallback(() => {
    const local = videoRef.current;
    if (!local || local.readyState < 2) return null;
    const canvas = document.createElement("canvas");
    const backdrop = getBackground(settingsRef.current.backgroundId);
    ensureBackdropImage(backdrop, imageCache.current);
    const localPerson = buildPerson(local, settingsRef.current.mirror);
    const remotePerson = buildPerson(
      remoteVideoRef.current,
      settingsRef.current.mirror,
    );

    if (segRef.current === "failed") {
      // Still dual-layout but raw frames
      canvas.width = CAPTURE_WIDTH;
      canvas.height = CAPTURE_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = backdrop.kind === "solid" ? backdrop.color : "#0F766E";
      ctx.fillRect(0, 0, CAPTURE_WIDTH, CAPTURE_HEIGHT);
      const half = CAPTURE_WIDTH / 2;
      if (remoteVideoRef.current && remoteVideoRef.current.readyState >= 2) {
        drawMirroredCover(
          ctx,
          remoteVideoRef.current,
          remoteVideoRef.current.videoWidth,
          remoteVideoRef.current.videoHeight,
          half,
          CAPTURE_HEIGHT,
          settingsRef.current.mirror,
        );
      } else {
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.fillRect(0, 0, half, CAPTURE_HEIGHT);
      }
      // draw local on right — need a temp canvas because drawMirroredCover draws at 0,0
      const tmp = document.createElement("canvas");
      tmp.width = CAPTURE_WIDTH - half;
      tmp.height = CAPTURE_HEIGHT;
      const tctx = tmp.getContext("2d");
      if (tctx && localPerson) {
        drawMirroredCover(
          tctx,
          local,
          local.videoWidth,
          local.videoHeight,
          tmp.width,
          tmp.height,
          settingsRef.current.mirror,
        );
        ctx.drawImage(tmp, half, 0);
      }
      return canvas;
    }

    drawDualComposite(
      canvas,
      backdrop,
      localPerson,
      remotePerson,
      imageCache.current,
      CAPTURE_WIDTH,
      CAPTURE_HEIGHT,
    );
    return canvas;
  }, [buildPerson, videoRef]);

  const { phase, countdown, shots, flash, retake } = useCaptureLoop({
    mode: settings.mode,
    countdownSec: settings.countdownSec,
    grabFrame,
    externalFireAt,
    syncDriven: true,
  });

  useEffect(() => {
    const loop = () => {
      const local = videoRef.current;
      const canvas = previewRef.current;
      if (local && canvas && local.readyState >= 2) {
        const backdrop = getBackground(settingsRef.current.backgroundId);
        ensureBackdropImage(backdrop, imageCache.current);
        const w = PREVIEW_PROCESS_WIDTH;
        const h = Math.round(w / (CAPTURE_WIDTH / CAPTURE_HEIGHT));
        drawDualComposite(
          canvas,
          backdrop,
          buildPerson(local, settingsRef.current.mirror),
          buildPerson(remoteVideoRef.current, settingsRef.current.mirror),
          imageCache.current,
          w,
          h,
        );
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [buildPerson, videoRef]);

  const patchSettings = async (partial: Partial<RoomSettings>) => {
    if (role !== "host" || !token) return;
    const res = await fetch(`/api/rooms/${upper}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, settings: partial }),
    });
    if (res.ok) {
      const data = await res.json();
      setRoom(data.room);
    }
  };

  const hostStart = async () => {
    if (role !== "host" || !token) return;
    const serverNow = serverNowFromOffset(clockOffset);
    const fireAt = serverNow + settings.countdownSec * 1000;
    const roundId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    lastRoundRef.current = roundId;
    const msg: ShutterMessage = {
      type: "shutter",
      fireAt,
      shotIndex: 0,
      roundId,
    };
    sendShutter(msg);
    await fetch(`/api/rooms/${upper}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        phase: "shooting",
        shutter: { fireAt, shotIndex: 0, roundId },
      }),
    });
    setExternalFireAt(Date.now() + (fireAt - serverNow));
  };

  const hostNext = async () => {
    if (role !== "host" || !token) return;
    if (settings.mode !== "manual") return;
    await hostStart();
  };

  // Auto mode: host schedules the next shared fireAt after each gap
  useEffect(() => {
    if (role !== "host" || !token) return;
    if (settings.mode !== "auto") return;
    if (phase !== "between") return;
    if (shots.length === 0 || shots.length >= SHOT_COUNT) return;
    const t = setTimeout(() => {
      void hostStart();
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, shots.length, role, settings.mode]);

  const onDownload = async () => {
    if (shots.length < SHOT_COUNT) return;
    const strip = composeStrip(shots, { frameId: settings.frameId });
    await downloadCanvasPng(strip, `pictayo-room-${upper}.png`);
  };

  const copyLink = async () => {
    const url = `${window.location.origin}/room/${upper}`;
    await navigator.clipboard.writeText(url);
    setCopyDone(true);
    setTimeout(() => setCopyDone(false), 1500);
  };

  const peerLabel = useMemo(() => {
    const map: Record<PeerStatus, string> = {
      idle: "idle",
      signaling: "connecting…",
      connected: "connected",
      failed: "failed (strict NAT? STUN-only)",
      disconnected: "disconnected",
    };
    return map[peerStatus];
  }, [peerStatus]);

  const isHost = role === "host";
  const busy = phase === "countdown" || phase === "capture";
  const lobbyWaiting = !bothPresent;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1.25rem",
        width: "100%",
        maxWidth: 720,
        margin: "0 auto",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.5rem",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <strong>Room {upper}</strong>
          <span style={{ color: theme.colors.muted }}>
            {" "}
            · {role ?? "…"} · WebRTC {peerLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void copyLink()}
          style={{
            minHeight: 44,
            padding: "0.5rem 1rem",
            borderRadius: theme.radius.md,
            border: `1px solid ${theme.colors.border}`,
            background: theme.colors.surface,
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          {copyDone ? "Copied" : "Copy link"}
        </button>
      </div>

      {joinError && (
        <p style={{ color: theme.colors.danger, margin: 0 }}>{joinError}</p>
      )}

      {lobbyWaiting && !joinError && (
        <p style={{ color: theme.colors.muted, margin: 0 }}>
          Waiting for partner… Share the link. Both need a fresh heartbeat
          before live preview starts.
        </p>
      )}

      <div style={{ position: "relative", width: "100%" }}>
        <video ref={videoRef} playsInline muted style={{ display: "none" }} />
        <video
          ref={remoteVideoRef}
          playsInline
          muted
          style={{ display: "none" }}
        />
        <canvas
          ref={previewRef}
          style={{
            width: "100%",
            aspectRatio: "4 / 3",
            background: theme.colors.ink,
            borderRadius: theme.radius.lg,
            display: "block",
          }}
        />
        {countdown != null && phase === "countdown" && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              fontSize: "5rem",
              fontWeight: 700,
              color: "#fff",
              textShadow: "0 2px 12px rgba(0,0,0,0.45)",
              pointerEvents: "none",
            }}
          >
            {countdown}
          </div>
        )}
        {flash && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: theme.colors.flash,
              opacity: 0.85,
              borderRadius: theme.radius.lg,
              pointerEvents: "none",
            }}
          />
        )}
      </div>

      {(camStatus === "denied" ||
        camStatus === "missing" ||
        camStatus === "error") && (
        <p style={{ color: theme.colors.danger, margin: 0 }}>
          {errorMessage}
          <button
            type="button"
            onClick={() => void startCam()}
            style={{ marginLeft: 8 }}
          >
            Retry
          </button>
        </p>
      )}

      {peerStatus === "failed" && (
        <p style={{ color: theme.colors.danger, margin: 0 }}>
          Peer connection failed. PicTayo uses STUN only — some networks block
          direct WebRTC.
        </p>
      )}

      <BoothControls
        mode={settings.mode}
        countdownSec={settings.countdownSec}
        backgroundId={settings.backgroundId}
        frameId={settings.frameId}
        mirror={settings.mirror}
        readOnly={!isHost}
        disabled={busy || camStatus !== "live" || lobbyWaiting}
        canStart={
          isHost &&
          camStatus === "live" &&
          bothPresent &&
          (phase === "idle" || phase === "review")
        }
        canNext={
          isHost && phase === "between" && settings.mode === "manual"
        }
        canRetake={shots.length > 0 || phase === "review"}
        canDownload={shots.length >= SHOT_COUNT}
        onMode={(m: CaptureMode) => void patchSettings({ mode: m })}
        onCountdown={(s: CountdownSec) => void patchSettings({ countdownSec: s })}
        onBackground={(id) => void patchSettings({ backgroundId: id })}
        onFrame={(id) => void patchSettings({ frameId: id })}
        onMirror={(v) => void patchSettings({ mirror: v })}
        onStart={() => void hostStart()}
        onNext={() => void hostNext()}
        onRetake={retake}
        onDownload={() => void onDownload()}
      />

      {/* Guest still needs retake/download locally */}
      {!isHost && (
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button
            type="button"
            onClick={retake}
            disabled={shots.length === 0 && phase !== "review"}
            style={{
              minHeight: 44,
              padding: "0.65rem 1rem",
              borderRadius: theme.radius.md,
              border: `1px solid ${theme.colors.border}`,
              background: theme.colors.surface,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Retake
          </button>
          <button
            type="button"
            onClick={() => void onDownload()}
            disabled={shots.length < SHOT_COUNT}
            style={{
              minHeight: 44,
              padding: "0.65rem 1rem",
              borderRadius: theme.radius.md,
              border: `1px solid ${theme.colors.accent}`,
              background: theme.colors.accent,
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Download PNG
          </button>
        </div>
      )}

      <StripPreview shots={shots} frameId={settings.frameId} />
    </div>
  );
}
