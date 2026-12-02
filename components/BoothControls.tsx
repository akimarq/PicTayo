"use client";

import type { CSSProperties } from "react";
import { backgrounds } from "@/lib/backgrounds";
import type { CaptureMode, CountdownSec } from "@/lib/capture/constants";
import { frames } from "@/lib/frames";
import { theme } from "@/lib/theme";

type Props = {
  mode: CaptureMode;
  countdownSec: CountdownSec;
  backgroundId: string;
  frameId: string;
  mirror: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  canStart: boolean;
  canNext: boolean;
  canRetake: boolean;
  canDownload: boolean;
  onMode: (m: CaptureMode) => void;
  onCountdown: (s: CountdownSec) => void;
  onBackground: (id: string) => void;
  onFrame: (id: string) => void;
  onMirror: (v: boolean) => void;
  onStart: () => void;
  onNext: () => void;
  onRetake: () => void;
  onDownload: () => void;
};

const btn: CSSProperties = {
  minHeight: 44,
  padding: "0.65rem 1rem",
  borderRadius: theme.radius.md,
  border: `1px solid ${theme.colors.border}`,
  background: theme.colors.surface,
  color: theme.colors.ink,
  fontWeight: 600,
  cursor: "pointer",
  fontSize: "0.95rem",
};

const primary: CSSProperties = {
  ...btn,
  background: theme.colors.accent,
  borderColor: theme.colors.accent,
  color: "#fff",
};

export function BoothControls({
  mode,
  countdownSec,
  backgroundId,
  frameId,
  mirror,
  readOnly,
  disabled,
  canStart,
  canNext,
  canRetake,
  canDownload,
  onMode,
  onCountdown,
  onBackground,
  onFrame,
  onMirror,
  onStart,
  onNext,
  onRetake,
  onDownload,
}: Props) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        width: "100%",
      }}
    >
      <fieldset
        disabled={readOnly || disabled}
        style={{ border: "none", padding: 0, margin: 0 }}
      >
        <legend
          style={{
            fontSize: "0.8rem",
            color: theme.colors.muted,
            marginBottom: "0.4rem",
          }}
        >
          Mode {readOnly ? "(host controls)" : ""}
        </legend>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {(["auto", "manual"] as CaptureMode[]).map((m) => (
            <button
              key={m}
              type="button"
              style={{
                ...btn,
                background: mode === m ? theme.colors.ink : theme.colors.surface,
                color: mode === m ? "#fff" : theme.colors.ink,
              }}
              onClick={() => onMode(m)}
            >
              {m === "auto" ? "Auto" : "Manual"}
            </button>
          ))}
          {([3, 5] as CountdownSec[]).map((s) => (
            <button
              key={s}
              type="button"
              style={{
                ...btn,
                background:
                  countdownSec === s ? theme.colors.ink : theme.colors.surface,
                color: countdownSec === s ? "#fff" : theme.colors.ink,
              }}
              onClick={() => onCountdown(s)}
            >
              {s}s
            </button>
          ))}
          <button
            type="button"
            style={{
              ...btn,
              background: mirror ? theme.colors.ink : theme.colors.surface,
              color: mirror ? "#fff" : theme.colors.ink,
            }}
            onClick={() => onMirror(!mirror)}
          >
            Mirror {mirror ? "on" : "off"}
          </button>
        </div>
      </fieldset>

      <div>
        <div
          style={{
            fontSize: "0.8rem",
            color: theme.colors.muted,
            marginBottom: "0.4rem",
          }}
        >
          Backdrop
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
          {backgrounds.map((b) => (
            <button
              key={b.id}
              type="button"
              disabled={readOnly || disabled}
              title={b.label}
              onClick={() => onBackground(b.id)}
              style={{
                width: 40,
                height: 40,
                borderRadius: theme.radius.sm,
                border:
                  backgroundId === b.id
                    ? `2px solid ${theme.colors.ink}`
                    : `1px solid ${theme.colors.border}`,
                background:
                  b.kind === "solid"
                    ? b.color
                    : `center / cover url(${b.src})`,
                cursor: readOnly ? "default" : "pointer",
                padding: 0,
              }}
              aria-label={b.label}
            />
          ))}
        </div>
      </div>

      <div>
        <div
          style={{
            fontSize: "0.8rem",
            color: theme.colors.muted,
            marginBottom: "0.4rem",
          }}
        >
          Strip frame
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {frames.map((f) => (
            <button
              key={f.id}
              type="button"
              disabled={readOnly || disabled}
              style={{
                ...btn,
                background:
                  frameId === f.id ? theme.colors.ink : theme.colors.surface,
                color: frameId === f.id ? "#fff" : theme.colors.ink,
              }}
              onClick={() => onFrame(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <button
          type="button"
          style={primary}
          disabled={!canStart || disabled || readOnly}
          onClick={onStart}
        >
          Start
        </button>
        <button
          type="button"
          style={btn}
          disabled={!canNext || disabled || readOnly}
          onClick={onNext}
        >
          Next shot
        </button>
        <button
          type="button"
          style={btn}
          disabled={!canRetake}
          onClick={onRetake}
        >
          Retake
        </button>
        <button
          type="button"
          style={primary}
          disabled={!canDownload}
          onClick={onDownload}
        >
          Download PNG
        </button>
      </div>
    </div>
  );
}
