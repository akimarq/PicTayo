"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BoothControls } from "@/components/BoothControls";
import { CutoutTuning } from "@/components/CutoutTuning";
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
import { DEFAULT_CUTOUT_PARAMS, type CutoutParams } from "@/lib/cutout/cutoutParams";
import {
  drawSingleComposite,
  ensureBackdropImage,
  type PersonLayer,
} from "@/lib/cutout/drawComposite";
import { useSelfieSegmentation } from "@/lib/cutout/useSelfieSegmentation";
import { defaultBackgroundId } from "@/lib/backgrounds";
import { defaultFrameId } from "@/lib/frames";
import { theme } from "@/lib/theme";

export function SoloBooth() {
  const { videoRef, status, errorMessage } = useWebcam();
  const { status: segStatus, segmentVideo } = useSelfieSegmentation();
  const previewRef = useRef<HTMLCanvasElement>(null);
  const bakeRef = useRef<HTMLCanvasElement | null>(null);
  const imageCache = useRef(new Map<string, HTMLImageElement>());
  const rafRef = useRef<number>(0);

  const [mode, setMode] = useState<CaptureMode>("auto");
  const [countdownSec, setCountdownSec] = useState<CountdownSec>(3);
  const [backgroundId, setBackgroundId] = useState(defaultBackgroundId);
  const [frameId, setFrameId] = useState(defaultFrameId);
  const [mirror, setMirror] = useState(true);
  const [cutoutParams, setCutoutParams] = useState<CutoutParams>(
    DEFAULT_CUTOUT_PARAMS,
  );

  const settingsRef = useRef({
    backgroundId,
    mirror,
    segStatus,
    cutoutParams,
  });
  settingsRef.current = { backgroundId, mirror, segStatus, cutoutParams };

  const grabFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return null;
    const canvas = document.createElement("canvas");
    canvas.width = CAPTURE_WIDTH;
    canvas.height = CAPTURE_HEIGHT;
    const backdrop = getBackground(settingsRef.current.backgroundId);
    ensureBackdropImage(backdrop, imageCache.current);

    let person: PersonLayer | null = null;
    if (video.videoWidth > 0) {
      const mask =
        settingsRef.current.segStatus === "ready"
          ? segmentVideo(video, settingsRef.current.cutoutParams)
          : null;
      person = {
        source: video,
        srcW: video.videoWidth,
        srcH: video.videoHeight,
        mask,
        mirror: settingsRef.current.mirror,
      };
    }

    if (settingsRef.current.segStatus === "failed" || !person?.mask) {
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      if (settingsRef.current.segStatus === "ready" && person) {
        drawSingleComposite(
          canvas,
          backdrop,
          person,
          imageCache.current,
          CAPTURE_WIDTH,
          CAPTURE_HEIGHT,
        );
      } else if (person) {
        // Raw mirrored camera fallback
        drawMirroredCover(
          ctx,
          video,
          video.videoWidth,
          video.videoHeight,
          CAPTURE_WIDTH,
          CAPTURE_HEIGHT,
          settingsRef.current.mirror,
        );
      }
    } else {
      drawSingleComposite(
        canvas,
        backdrop,
        person,
        imageCache.current,
        CAPTURE_WIDTH,
        CAPTURE_HEIGHT,
      );
    }
    return canvas;
  }, [segmentVideo, videoRef]);

  const {
    phase,
    countdown,
    shots,
    flash,
    start,
    nextShot,
    retake,
  } = useCaptureLoop({
    mode,
    countdownSec,
    grabFrame,
  });

  useEffect(() => {
    const loop = () => {
      const video = videoRef.current;
      const canvas = previewRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
        const backdrop = getBackground(settingsRef.current.backgroundId);
        ensureBackdropImage(backdrop, imageCache.current);
        const w = PREVIEW_PROCESS_WIDTH;
        const h = Math.round(w / (CAPTURE_WIDTH / CAPTURE_HEIGHT));
        const mask =
          settingsRef.current.segStatus === "ready"
            ? segmentVideo(video, settingsRef.current.cutoutParams)
            : null;

        if (settingsRef.current.segStatus === "ready" && mask) {
          drawSingleComposite(
            canvas,
            backdrop,
            {
              source: video,
              srcW: video.videoWidth,
              srcH: video.videoHeight,
              mask,
              mirror: settingsRef.current.mirror,
            },
            imageCache.current,
            w,
            h,
          );
        } else {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            drawMirroredCover(
              ctx,
              video,
              video.videoWidth,
              video.videoHeight,
              w,
              h,
              settingsRef.current.mirror,
            );
          }
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [segmentVideo, videoRef]);

  const onDownload = async () => {
    if (shots.length < SHOT_COUNT) return;
    const strip = composeStrip(shots, { frameId });
    bakeRef.current = strip;
    await downloadCanvasPng(strip);
  };

  const busy = phase === "countdown" || phase === "capture";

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
      <div style={{ position: "relative", width: "100%" }}>
        <video
          ref={videoRef}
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

      {(status === "denied" ||
        status === "missing" ||
        status === "error" ||
        status === "requesting") && (
        <p style={{ color: theme.colors.danger, margin: 0 }}>
          {errorMessage ??
            (status === "requesting"
              ? "Requesting camera…"
              : "Camera unavailable.")}
        </p>
      )}

      <p style={{ margin: 0, color: theme.colors.muted, fontSize: "0.9rem" }}>
        Cutout:{" "}
        {segStatus === "loading"
          ? "loading…"
          : segStatus === "ready"
            ? "ready"
            : "unavailable — capturing raw camera"}
        {" · "}
        Phase: {phase}
        {shots.length > 0 ? ` · ${shots.length}/${SHOT_COUNT}` : ""}
      </p>

      {segStatus === "ready" && (
        <CutoutTuning params={cutoutParams} onChange={setCutoutParams} />
      )}

      <BoothControls
        mode={mode}
        countdownSec={countdownSec}
        backgroundId={backgroundId}
        frameId={frameId}
        mirror={mirror}
        disabled={busy || status !== "live"}
        canStart={status === "live" && (phase === "idle" || phase === "review")}
        canNext={phase === "between" && mode === "manual"}
        canRetake={shots.length > 0 || phase === "review"}
        canDownload={shots.length >= SHOT_COUNT}
        onMode={setMode}
        onCountdown={setCountdownSec}
        onBackground={setBackgroundId}
        onFrame={setFrameId}
        onMirror={setMirror}
        onStart={start}
        onNext={nextShot}
        onRetake={retake}
        onDownload={() => void onDownload()}
      />

      <StripPreview shots={shots} frameId={frameId} />
    </div>
  );
}
