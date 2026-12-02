/** Single bake-buffer size for every shot (4:3). */
export const CAPTURE_WIDTH = 960;
export const CAPTURE_HEIGHT = 720;
export const CAPTURE_ASPECT = CAPTURE_WIDTH / CAPTURE_HEIGHT;

export const SHOT_COUNT = 4;
export const AUTO_GAP_MS = 1000;
export const PREVIEW_PROCESS_WIDTH = 640;

export type CaptureMode = "auto" | "manual";
export type CountdownSec = 3 | 5;

export type ShotPhase =
  | "idle"
  | "countdown"
  | "capture"
  | "between"
  | "review";
