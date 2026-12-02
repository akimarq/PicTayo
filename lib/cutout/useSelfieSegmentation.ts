"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_CUTOUT_PARAMS,
  type CutoutParams,
} from "@/lib/cutout/cutoutParams";
import {
  createMaskScratch,
  processConfidenceMask,
  type MaskScratch,
} from "@/lib/cutout/processMask";

export type SegmenterStatus = "loading" | "ready" | "failed";

type MPMask = {
  getAsUint8Array?: () => Uint8Array;
  getAsFloat32Array?: () => Float32Array;
  width: number;
  height: number;
  close?: () => void;
};

type ImageSegmenterLike = {
  segmentForVideo: (
    video: HTMLVideoElement,
    timestamp: number,
  ) => {
    confidenceMasks?: MPMask[] | null;
    categoryMask?: MPMask | null;
  };
  close?: () => void;
};

function scoresFromConfidence(mask: MPMask, w: number, h: number): Float32Array | null {
  const f32 = mask.getAsFloat32Array?.();
  if (f32 && f32.length >= w * h) {
    return f32.length === w * h ? f32 : f32.subarray(0, w * h);
  }
  const u8 = mask.getAsUint8Array?.();
  if (!u8 || u8.length < w * h) return null;
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = u8[i] / 255;
  return out;
}

/** Category fallback: selfie model uses 0 = person. */
function scoresFromCategory(mask: MPMask, w: number, h: number): Float32Array | null {
  const u8 = mask.getAsUint8Array?.();
  if (u8 && u8.length >= w * h) {
    const out = new Float32Array(w * h);
    for (let i = 0; i < out.length; i++) out[i] = u8[i] === 0 ? 1 : 0;
    return out;
  }
  const f32 = mask.getAsFloat32Array?.();
  if (!f32 || f32.length < w * h) return null;
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = f32[i] < 0.5 ? 1 : 0;
  return out;
}

/**
 * MediaPipe selfie segmentation from local /public/mediapipe assets.
 * Confidence masks + temporal/edge post-process for smoother cutouts.
 * Falls back to status "failed" so callers can capture raw camera.
 */
export function useSelfieSegmentation() {
  const segmenterRef = useRef<ImageSegmenterLike | null>(null);
  const [status, setStatus] = useState<SegmenterStatus>("loading");
  const lastMaskRef = useRef<ImageData | null>(null);
  const emaRef = useRef<Float32Array | null>(null);
  const scratchRef = useRef<MaskScratch | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const { ImageSegmenter, FilesetResolver } = vision;

        const wasm = await FilesetResolver.forVisionTasks("/mediapipe");
        const options = {
          baseOptions: {
            modelAssetPath: "/mediapipe/selfie_segmenter.tflite",
            delegate: "GPU" as const,
          },
          runningMode: "VIDEO" as const,
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        };

        let segmenter: ImageSegmenterLike;
        try {
          segmenter = (await ImageSegmenter.createFromOptions(
            wasm,
            options,
          )) as unknown as ImageSegmenterLike;
        } catch {
          segmenter = (await ImageSegmenter.createFromOptions(wasm, {
            ...options,
            baseOptions: {
              ...options.baseOptions,
              delegate: "CPU",
            },
          })) as unknown as ImageSegmenterLike;
        }

        if (cancelled) {
          segmenter.close?.();
          return;
        }
        segmenterRef.current = segmenter;
        scratchRef.current = createMaskScratch();
        setStatus("ready");
      } catch (err) {
        console.warn("Selfie segmentation unavailable; using raw camera.", err);
        if (!cancelled) setStatus("failed");
      }
    }

    void init();
    return () => {
      cancelled = true;
      segmenterRef.current?.close?.();
      segmenterRef.current = null;
      scratchRef.current = null;
      emaRef.current = null;
    };
  }, []);

  const segmentVideo = useCallback(
    (
      video: HTMLVideoElement,
      params: CutoutParams = DEFAULT_CUTOUT_PARAMS,
    ): ImageData | null => {
      const segmenter = segmenterRef.current;
      const scratch = scratchRef.current;
      if (!segmenter || !scratch || status !== "ready") return null;
      if (video.readyState < 2 || video.videoWidth === 0) return null;

      try {
        const result = segmenter.segmentForVideo(video, performance.now());
        const conf = result.confidenceMasks?.[0] ?? null;
        const cat = result.categoryMask ?? null;

        let w = 0;
        let h = 0;
        let scores: Float32Array | null = null;

        if (conf) {
          w = conf.width;
          h = conf.height;
          scores = scoresFromConfidence(conf, w, h);
          conf.close?.();
        }
        if (!scores && cat) {
          w = cat.width;
          h = cat.height;
          scores = scoresFromCategory(cat, w, h);
          cat.close?.();
        } else if (cat) {
          cat.close?.();
        }

        if (!scores || w <= 0 || h <= 0) {
          return lastMaskRef.current;
        }

        const { image, ema } = processConfidenceMask(
          scores,
          w,
          h,
          params,
          emaRef.current,
          scratch,
        );
        emaRef.current = ema;
        lastMaskRef.current = image;
        return image;
      } catch (err) {
        console.warn("segmentForVideo failed", err);
        return lastMaskRef.current;
      }
    },
    [status],
  );

  return { status, segmentVideo, lastMaskRef };
}
