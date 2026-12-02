"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SegmenterStatus = "loading" | "ready" | "failed";

type ImageSegmenterLike = {
  segmentForVideo: (
    video: HTMLVideoElement,
    timestamp: number,
  ) => {
    categoryMask?: {
      getAsUint8Array?: () => Uint8Array;
      getAsFloat32Array?: () => Float32Array;
      width: number;
      height: number;
      close?: () => void;
    } | null;
  };
  close?: () => void;
};

/**
 * MediaPipe selfie segmentation from local /public/mediapipe assets.
 * Falls back to status "failed" so callers can capture raw camera.
 */
export function useSelfieSegmentation() {
  const segmenterRef = useRef<ImageSegmenterLike | null>(null);
  const [status, setStatus] = useState<SegmenterStatus>("loading");
  const lastMaskRef = useRef<ImageData | null>(null);
  const timestampRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const { ImageSegmenter, FilesetResolver } = vision;

        const wasm = await FilesetResolver.forVisionTasks("/mediapipe");
        let segmenter: ImageSegmenterLike;
        try {
          segmenter = (await ImageSegmenter.createFromOptions(wasm, {
            baseOptions: {
              modelAssetPath: "/mediapipe/selfie_segmenter.tflite",
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            outputCategoryMask: true,
            outputConfidenceMasks: false,
          })) as unknown as ImageSegmenterLike;
        } catch {
          segmenter = (await ImageSegmenter.createFromOptions(wasm, {
            baseOptions: {
              modelAssetPath: "/mediapipe/selfie_segmenter.tflite",
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            outputCategoryMask: true,
            outputConfidenceMasks: false,
          })) as unknown as ImageSegmenterLike;
        }

        if (cancelled) {
          segmenter.close?.();
          return;
        }
        segmenterRef.current = segmenter;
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
    };
  }, []);

  const segmentVideo = useCallback(
    (video: HTMLVideoElement): ImageData | null => {
      const segmenter = segmenterRef.current;
      if (!segmenter || status !== "ready") return null;
      if (video.readyState < 2 || video.videoWidth === 0) return null;

      try {
        timestampRef.current += 1;
        const result = segmenter.segmentForVideo(video, performance.now());
        const mask = result.categoryMask;
        if (!mask) return null;

        const w = mask.width;
        const h = mask.height;
        const data = new ImageData(w, h);

        const u8 = mask.getAsUint8Array?.();
        if (u8) {
          for (let i = 0; i < u8.length; i++) {
            // selfie_segmenter category mask: 0 = person, nonzero = background.
            const v = u8[i];
            const alpha = v === 0 ? 255 : 0;
            const o = i * 4;
            data.data[o] = alpha;
            data.data[o + 1] = alpha;
            data.data[o + 2] = alpha;
            data.data[o + 3] = 255;
          }
        } else {
          const f32 = mask.getAsFloat32Array?.();
          if (!f32) {
            mask.close?.();
            return lastMaskRef.current;
          }
          for (let i = 0; i < f32.length; i++) {
            // Category as float: low (~0) = person, high = background.
            const alpha = f32[i] < 0.5 ? 255 : 0;
            const o = i * 4;
            data.data[o] = alpha;
            data.data[o + 1] = alpha;
            data.data[o + 2] = alpha;
            data.data[o + 3] = 255;
          }
        }

        mask.close?.();
        lastMaskRef.current = data;
        return data;
      } catch (err) {
        console.warn("segmentForVideo failed", err);
        return lastMaskRef.current;
      }
    },
    [status],
  );

  return { status, segmentVideo, lastMaskRef };
}
