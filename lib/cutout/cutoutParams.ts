/** Live-tunable cutout post-process params (solo booth sliders). */

export type CutoutParams = {
  /** Person threshold — higher keeps less (drops chair bleed). */
  strictness: number;
  /** Temporal EMA weight on previous mask — higher = steadier edges. */
  smoothness: number;
  /** Blur radius in px applied to the mask before alpha. */
  edgeSoftness: number;
};

export const DEFAULT_CUTOUT_PARAMS: CutoutParams = {
  strictness: 0.65,
  smoothness: 0.7,
  edgeSoftness: 4,
};

export const CUTOUT_PARAM_RANGES = {
  strictness: { min: 0.35, max: 0.9, step: 0.01 },
  smoothness: { min: 0, max: 0.95, step: 0.01 },
  edgeSoftness: { min: 0, max: 12, step: 1 },
} as const;

/** Drop foreground blobs smaller than this fraction of the mask area. */
export const MIN_BLOB_AREA_FRACTION = 0.0015;
