import {
  MIN_BLOB_AREA_FRACTION,
  type CutoutParams,
} from "@/lib/cutout/cutoutParams";

export type MaskScratch = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  blurCanvas: HTMLCanvasElement;
  blurCtx: CanvasRenderingContext2D;
  work: Float32Array | null;
  eroded: Uint8Array | null;
  visited: Uint8Array | null;
  w: number;
  h: number;
};

export function createMaskScratch(): MaskScratch {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const blurCanvas = document.createElement("canvas");
  const blurCtx = blurCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !blurCtx) throw new Error("2d context unavailable");
  return {
    canvas,
    ctx,
    blurCanvas,
    blurCtx,
    work: null,
    eroded: null,
    visited: null,
    w: 0,
    h: 0,
  };
}

function ensureBuffers(scratch: MaskScratch, w: number, h: number): void {
  const n = w * h;
  if (scratch.w === w && scratch.h === h && scratch.work) return;
  scratch.w = w;
  scratch.h = h;
  scratch.work = new Float32Array(n);
  scratch.eroded = new Uint8Array(n);
  scratch.visited = new Uint8Array(n);
  scratch.canvas.width = w;
  scratch.canvas.height = h;
  scratch.blurCanvas.width = w;
  scratch.blurCanvas.height = h;
}

/**
 * Gate scores by strictness, 1px erode, drop tiny blobs, EMA with previous,
 * then optional canvas blur feather → grayscale ImageData (R=G=B=alpha).
 */
export function processConfidenceMask(
  scores: Float32Array,
  w: number,
  h: number,
  params: CutoutParams,
  prevEma: Float32Array | null,
  scratch: MaskScratch,
): { image: ImageData; ema: Float32Array } {
  ensureBuffers(scratch, w, h);
  const n = w * h;
  const work = scratch.work!;
  const eroded = scratch.eroded!;
  const visited = scratch.visited!;

  const threshold = params.strictness;

  // 1) Strictness gate — keep soft score above threshold, else 0.
  for (let i = 0; i < n; i++) {
    const s = scores[i];
    work[i] = s >= threshold ? s : 0;
  }

  // 2) 1px binary erode on gated mask (shrinks chair speckles into gaps).
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (work[i] <= 0) {
        eroded[i] = 0;
        continue;
      }
      let keep = 1;
      for (let dy = -1; dy <= 1 && keep; dy++) {
        for (let dx = -1; dx <= 1 && keep; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || work[ny * w + nx] <= 0) {
            keep = 0;
          }
        }
      }
      eroded[i] = keep;
    }
  }

  for (let i = 0; i < n; i++) {
    if (!eroded[i]) work[i] = 0;
  }

  // 3) Drop tiny disconnected foreground blobs.
  visited.fill(0);
  const minArea = Math.max(8, Math.floor(n * MIN_BLOB_AREA_FRACTION));
  const stack: number[] = [];

  for (let start = 0; start < n; start++) {
    if (work[start] <= 0 || visited[start]) continue;
    stack.length = 0;
    stack.push(start);
    visited[start] = 1;
    const blob: number[] = [start];

    while (stack.length) {
      const i = stack.pop()!;
      const x = i % w;
      const y = (i / w) | 0;
      const neighbors = [i - 1, i + 1, i - w, i + w];
      for (const ni of neighbors) {
        if (ni < 0 || ni >= n || visited[ni] || work[ni] <= 0) continue;
        const nx = ni % w;
        const ny = (ni / w) | 0;
        // Avoid wrapping left/right edges.
        if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
        visited[ni] = 1;
        stack.push(ni);
        blob.push(ni);
      }
    }

    if (blob.length < minArea) {
      for (const i of blob) work[i] = 0;
    }
  }

  // 4) Temporal EMA.
  const smoothness = Math.min(0.95, Math.max(0, params.smoothness));
  const ema = prevEma && prevEma.length === n ? prevEma : new Float32Array(n);
  if (!prevEma || prevEma.length !== n) {
    ema.set(work);
  } else {
    const keep = smoothness;
    const fresh = 1 - smoothness;
    for (let i = 0; i < n; i++) {
      ema[i] = keep * ema[i] + fresh * work[i];
    }
  }

  // 5) Write grayscale ImageData, optional blur feather.
  const image = new ImageData(w, h);
  const data = image.data;
  for (let i = 0; i < n; i++) {
    const a = Math.round(Math.min(1, Math.max(0, ema[i])) * 255);
    const o = i * 4;
    data[o] = a;
    data[o + 1] = a;
    data[o + 2] = a;
    data[o + 3] = 255;
  }

  const blurPx = Math.round(params.edgeSoftness);
  if (blurPx <= 0) {
    return { image, ema };
  }

  const { canvas, ctx, blurCanvas, blurCtx } = scratch;
  ctx.filter = "none";
  ctx.putImageData(image, 0, 0);
  blurCtx.clearRect(0, 0, w, h);
  blurCtx.filter = `blur(${blurPx}px)`;
  blurCtx.drawImage(canvas, 0, 0);
  blurCtx.filter = "none";
  const feathered = blurCtx.getImageData(0, 0, w, h);
  return { image: feathered, ema };
}
