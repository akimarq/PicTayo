"use client";

import type { CSSProperties } from "react";
import {
  CUTOUT_PARAM_RANGES,
  type CutoutParams,
} from "@/lib/cutout/cutoutParams";
import { theme } from "@/lib/theme";

type Props = {
  params: CutoutParams;
  onChange: (next: CutoutParams) => void;
};

const labelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.35rem",
  fontSize: "0.9rem",
  color: theme.colors.ink,
};

const row: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  gap: "0.75rem",
};

export function CutoutTuning({ params, onChange }: Props) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "0.85rem",
        padding: "0.9rem 1rem",
        borderRadius: theme.radius.md,
        border: `1px solid ${theme.colors.border}`,
        background: theme.colors.surface,
      }}
    >
      <p
        style={{
          margin: 0,
          fontWeight: 600,
          fontSize: "0.95rem",
          color: theme.colors.ink,
        }}
      >
        Cutout tuning (test)
      </p>
      <label style={labelStyle}>
        <span style={row}>
          <span>Strictness</span>
          <span style={{ color: theme.colors.muted }}>
            {params.strictness.toFixed(2)}
          </span>
        </span>
        <input
          type="range"
          min={CUTOUT_PARAM_RANGES.strictness.min}
          max={CUTOUT_PARAM_RANGES.strictness.max}
          step={CUTOUT_PARAM_RANGES.strictness.step}
          value={params.strictness}
          onChange={(e) =>
            onChange({ ...params, strictness: Number(e.target.value) })
          }
        />
      </label>
      <label style={labelStyle}>
        <span style={row}>
          <span>Smoothness</span>
          <span style={{ color: theme.colors.muted }}>
            {params.smoothness.toFixed(2)}
          </span>
        </span>
        <input
          type="range"
          min={CUTOUT_PARAM_RANGES.smoothness.min}
          max={CUTOUT_PARAM_RANGES.smoothness.max}
          step={CUTOUT_PARAM_RANGES.smoothness.step}
          value={params.smoothness}
          onChange={(e) =>
            onChange({ ...params, smoothness: Number(e.target.value) })
          }
        />
      </label>
      <label style={labelStyle}>
        <span style={row}>
          <span>Edge Softness</span>
          <span style={{ color: theme.colors.muted }}>
            {Math.round(params.edgeSoftness)}px
          </span>
        </span>
        <input
          type="range"
          min={CUTOUT_PARAM_RANGES.edgeSoftness.min}
          max={CUTOUT_PARAM_RANGES.edgeSoftness.max}
          step={CUTOUT_PARAM_RANGES.edgeSoftness.step}
          value={params.edgeSoftness}
          onChange={(e) =>
            onChange({ ...params, edgeSoftness: Number(e.target.value) })
          }
        />
      </label>
    </div>
  );
}
