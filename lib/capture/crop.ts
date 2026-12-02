import { CAPTURE_ASPECT } from "./constants";

/** Center-crop source into a destination 4:3 rect (cover-fit). */
export function coverCropRect(
  srcW: number,
  srcH: number,
  destW: number,
  destH: number = destW / CAPTURE_ASPECT,
): { sx: number; sy: number; sw: number; sh: number; dw: number; dh: number } {
  const srcAspect = srcW / srcH;
  const destAspect = destW / destH;
  let sw: number;
  let sh: number;
  if (srcAspect > destAspect) {
    sh = srcH;
    sw = srcH * destAspect;
  } else {
    sw = srcW;
    sh = srcW / destAspect;
  }
  const sx = (srcW - sw) / 2;
  const sy = (srcH - sh) / 2;
  return { sx, sy, sw, sh, dw: destW, dh: destH };
}

/** Draw a video/canvas into dest with center-crop and optional horizontal mirror. */
export function drawMirroredCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
  mirror: boolean,
): void {
  const { sx, sy, sw, sh } = coverCropRect(srcW, srcH, destW, destH);
  ctx.save();
  if (mirror) {
    ctx.translate(destW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, destW, destH);
  ctx.restore();
}
