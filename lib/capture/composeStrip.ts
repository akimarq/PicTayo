import { getFrame, type StripFrame } from "@/lib/frames";
import { CAPTURE_HEIGHT, CAPTURE_WIDTH } from "./constants";

export type ComposeStripOptions = {
  frameId?: string;
  frame?: StripFrame;
  captionDate?: Date;
};

/**
 * Pure strip composer: four 4:3 canvases → one vertical PNG-ready canvas.
 * Geometry comes from lib/frames.ts (padding, gap, caption, colors).
 */
export function composeStrip(
  shots: HTMLCanvasElement[],
  options: ComposeStripOptions = {},
): HTMLCanvasElement {
  if (shots.length === 0) {
    throw new Error("composeStrip requires at least one shot");
  }

  const frame = options.frame ?? getFrame(options.frameId ?? "classic");
  const shotW = shots[0].width || CAPTURE_WIDTH;
  const shotH = shots[0].height || CAPTURE_HEIGHT;
  const n = shots.length;

  const contentH = n * shotH + (n - 1) * frame.gap;
  const width = shotW + frame.padding * 2;
  const height = contentH + frame.padding * 2 + frame.captionHeight;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D context unavailable");

  ctx.fillStyle = frame.borderColor;
  ctx.fillRect(0, 0, width, height);

  let y = frame.padding;
  for (let i = 0; i < n; i++) {
    ctx.drawImage(shots[i], frame.padding, y, shotW, shotH);
    y += shotH + (i < n - 1 ? frame.gap : 0);
  }

  if (frame.captionHeight > 0 && frame.captionTemplate) {
    const date = options.captionDate ?? new Date();
    const caption = frame.captionTemplate.replace(
      "{date}",
      date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
    );
    const bandY = height - frame.captionHeight;
    ctx.fillStyle = frame.captionBg;
    ctx.fillRect(0, bandY, width, frame.captionHeight);
    ctx.fillStyle = frame.captionColor;
    ctx.font = `${frame.captionSize}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, width / 2, bandY + frame.captionHeight / 2);
  }

  return canvas;
}

export function downloadCanvasPng(
  canvas: HTMLCanvasElement,
  filename = `pictayo-${Date.now()}.png`,
): Promise<void> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Failed to encode PNG"));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      resolve();
    }, "image/png");
  });
}
