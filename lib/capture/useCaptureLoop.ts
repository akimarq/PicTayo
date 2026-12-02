"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AUTO_GAP_MS,
  SHOT_COUNT,
  type CaptureMode,
  type CountdownSec,
  type ShotPhase,
} from "./constants";

type UseCaptureLoopOptions = {
  mode: CaptureMode;
  countdownSec: CountdownSec;
  /** Grab the current composited (or raw) frame into a canvas. */
  grabFrame: () => HTMLCanvasElement | null;
  /** Optional external fireAt (local epoch ms). When set, countdown derives from it. */
  externalFireAt?: number | null;
  /** When true, auto mode does not self-schedule; host fireAt drives the next shot. */
  syncDriven?: boolean;
  onComplete?: (shots: HTMLCanvasElement[]) => void;
};

export function useCaptureLoop({
  mode,
  countdownSec,
  grabFrame,
  externalFireAt = null,
  syncDriven = false,
  onComplete,
}: UseCaptureLoopOptions) {
  const [phase, setPhase] = useState<ShotPhase>("idle");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shots, setShots] = useState<HTMLCanvasElement[]>([]);
  const [flash, setFlash] = useState(false);
  const [shotIndex, setShotIndex] = useState(0);

  const phaseRef = useRef(phase);
  const shotsRef = useRef(shots);
  const modeRef = useRef(mode);
  const countdownSecRef = useRef(countdownSec);
  const grabRef = useRef(grabFrame);
  const onCompleteRef = useRef(onComplete);
  const syncDrivenRef = useRef(syncDriven);
  const lastExternalRef = useRef<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  phaseRef.current = phase;
  shotsRef.current = shots;
  modeRef.current = mode;
  countdownSecRef.current = countdownSec;
  grabRef.current = grabFrame;
  onCompleteRef.current = onComplete;
  syncDrivenRef.current = syncDriven;

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const retake = useCallback(() => {
    clearTimers();
    setShots([]);
    setShotIndex(0);
    setCountdown(null);
    setFlash(false);
    setPhase("idle");
  }, [clearTimers]);

  const captureOne = useCallback(() => {
    setPhase("capture");
    const frame = grabRef.current();
    if (!frame) {
      setPhase("idle");
      return;
    }
    setFlash(true);
    const nextShots = [...shotsRef.current, frame];
    setShots(nextShots);
    const nextIndex = nextShots.length;
    setShotIndex(nextIndex);

    const tFlash = setTimeout(() => setFlash(false), 120);
    timers.current.push(tFlash);

    if (nextShots.length >= SHOT_COUNT) {
      setPhase("review");
      setCountdown(null);
      onCompleteRef.current?.(nextShots);
      return;
    }

    setPhase("between");
    setCountdown(null);
    if (modeRef.current === "auto" && !syncDrivenRef.current) {
      const t = setTimeout(() => {
        beginCountdown(countdownSecRef.current);
      }, AUTO_GAP_MS);
      timers.current.push(t);
    }
  }, []);

  const beginCountdown = useCallback(
    (seconds: number, fromFireAt?: number | null) => {
      clearTimers();
      setPhase("countdown");

      const tick = () => {
        const now = Date.now();
        let remaining: number;
        if (fromFireAt != null) {
          remaining = Math.max(0, Math.ceil((fromFireAt - now) / 1000));
        } else {
          remaining = seconds;
        }

        setCountdown(remaining);

        if (fromFireAt != null) {
          if (now >= fromFireAt) {
            setCountdown(0);
            captureOne();
            return;
          }
          const t = setTimeout(tick, 50);
          timers.current.push(t);
          return;
        }

        if (remaining <= 0) {
          captureOne();
          return;
        }
        const t = setTimeout(() => {
          beginCountdown(remaining - 1);
        }, 1000);
        timers.current.push(t);
      };

      if (fromFireAt != null) {
        tick();
        return;
      }

      if (seconds <= 0) {
        setCountdown(0);
        captureOne();
        return;
      }

      setCountdown(seconds);
      const t = setTimeout(() => beginCountdown(seconds - 1), 1000);
      timers.current.push(t);
    },
    [captureOne, clearTimers],
  );

  const start = useCallback(() => {
    if (phaseRef.current !== "idle" && phaseRef.current !== "review") return;
    setShots([]);
    setShotIndex(0);
    beginCountdown(countdownSecRef.current);
  }, [beginCountdown]);

  const nextShot = useCallback(() => {
    if (phaseRef.current !== "between") return;
    if (modeRef.current !== "manual") return;
    beginCountdown(countdownSecRef.current);
  }, [beginCountdown]);

  /** Host/guest synced start using absolute fireAt timestamp. */
  const startSynced = useCallback(
    (fireAt: number) => {
      if (shotsRef.current.length >= SHOT_COUNT && phaseRef.current === "review") {
        setShots([]);
        setShotIndex(0);
      }
      beginCountdown(countdownSecRef.current, fireAt);
    },
    [beginCountdown],
  );

  useEffect(() => {
    if (externalFireAt == null) return;
    if (externalFireAt === lastExternalRef.current) return;
    if (externalFireAt <= Date.now() - 2000) return;
    lastExternalRef.current = externalFireAt;
    startSynced(externalFireAt);
  }, [externalFireAt, startSynced]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  return {
    phase,
    countdown,
    shots,
    shotIndex,
    flash,
    start,
    nextShot,
    retake,
    startSynced,
    setShots,
  };
}
