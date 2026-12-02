import type { Backdrop } from "@/lib/backgrounds";
import { CAPTURE_HEIGHT, CAPTURE_WIDTH } from "@/lib/capture/constants";
import { drawMirroredCover } from "@/lib/capture/crop";

export type PersonLayer = {
  source: CanvasImageSource;
  srcW: number;
  srcH: number;
  /** Category mask ImageData (same size as source), or null for raw draw. */
  mask: ImageData | null;
  mirror: boolean;
};

function fillBackdrop(
  ctx: CanvasRenderingContext2D,
  backdrop: Backdrop,
  w: number,
  h: number,
  imageCache: Map<string, HTMLImageElement>,
): void {
  if (backdrop.kind === "solid") {
    ctx.fillStyle = backdrop.color;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const img = imageCache.get(backdrop.src);
  if (img && img.complete && img.naturalWidth > 0) {
    drawMirroredCover(ctx, img, img.naturalWidth, img.naturalHeight, w, h, false);
  } else {
    ctx.fillStyle = "#0F766E";
    ctx.fillRect(0, 0, w, h);
  }
}

function drawPersonWithMask(
  ctx: CanvasRenderingContext2D,
  person: PersonLayer,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const off = document.createElement("canvas");
  off.width = dw;
  off.height = dh;
  const octx = off.getContext("2d");
  if (!octx) return;

  drawMirroredCover(
    octx,
    person.source,
    person.srcW,
    person.srcH,
    dw,
    dh,
    person.mirror,
  );

  if (person.mask) {
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = person.mask.width;
    maskCanvas.height = person.mask.height;
    const mctx = maskCanvas.getContext("2d");
    if (!mctx) return;
    mctx.putImageData(person.mask, 0, 0);

    // Apply mask into alpha of the person canvas (same cover crop + mirror).
    const alphaCanvas = document.createElement("canvas");
    alphaCanvas.width = dw;
    alphaCanvas.height = dh;
    const actx = alphaCanvas.getContext("2d");
    if (!actx) return;
    drawMirroredCover(
      actx,
      maskCanvas,
      maskCanvas.width,
      maskCanvas.height,
      dw,
      dh,
      person.mirror,
    );
    const personData = octx.getImageData(0, 0, dw, dh);
    const alphaData = actx.getImageData(0, 0, dw, dh);
    for (let i = 0; i < personData.data.length; i += 4) {
      // Category mask: near-white = person. Use red channel as alpha.
      personData.data[i + 3] = alphaData.data[i];
    }
    octx.putImageData(personData, 0, 0);
  }

  ctx.drawImage(off, dx, dy);
}

export function ensureBackdropImage(
  backdrop: Backdrop,
  cache: Map<string, HTMLImageElement>,
): void {
  if (backdrop.kind !== "image") return;
  if (cache.has(backdrop.src)) return;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = backdrop.src;
  cache.set(backdrop.src, img);
}

/** Single-person composite into a target canvas (booth mode). */
export function drawSingleComposite(
  target: HTMLCanvasElement,
  backdrop: Backdrop,
  person: PersonLayer | null,
  imageCache: Map<string, HTMLImageElement>,
  width = CAPTURE_WIDTH,
  height = CAPTURE_HEIGHT,
): void {
  target.width = width;
  target.height = height;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  fillBackdrop(ctx, backdrop, width, height, imageCache);
  if (!person) return;
  drawPersonWithMask(ctx, person, 0, 0, width, height);
}

/**
 * Dual composite: backdrop, remote (left half), local (right half).
 * Missing remote shows a placeholder panel.
 */
export function drawDualComposite(
  target: HTMLCanvasElement,
  backdrop: Backdrop,
  local: PersonLayer | null,
  remote: PersonLayer | null,
  imageCache: Map<string, HTMLImageElement>,
  width = CAPTURE_WIDTH,
  height = CAPTURE_HEIGHT,
): void {
  target.width = width;
  target.height = height;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  fillBackdrop(ctx, backdrop, width, height, imageCache);

  const half = Math.floor(width / 2);

  if (remote) {
    drawPersonWithMask(ctx, remote, 0, 0, half, height);
  } else {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(0, 0, half, height);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Waiting for partner", half / 2, height / 2);
  }

  if (local) {
    drawPersonWithMask(ctx, local, half, 0, width - half, height);
  }
}
