"use client";

import { useEffect, useState } from "react";
import { composeStrip } from "@/lib/capture/composeStrip";
import { theme } from "@/lib/theme";

type Props = {
  shots: HTMLCanvasElement[];
  frameId: string;
};

export function StripPreview({ shots, frameId }: Props) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (shots.length === 0) {
      setUrl(null);
      return;
    }
    const strip = composeStrip(shots, { frameId });
    const next = strip.toDataURL("image/png");
    setUrl(next);
  }, [shots, frameId]);

  if (!url) return null;

  return (
    <div style={{ width: "100%" }}>
      <div
        style={{
          fontSize: "0.8rem",
          color: theme.colors.muted,
          marginBottom: "0.5rem",
        }}
      >
        Strip preview
      </div>
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        {shots.map((s, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={s.toDataURL("image/png")}
            alt={`Shot ${i + 1}`}
            style={{
              width: 72,
              height: 54,
              objectFit: "cover",
              borderRadius: theme.radius.sm,
              border: `1px solid ${theme.colors.border}`,
            }}
          />
        ))}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Photo strip"
        style={{
          width: "100%",
          maxWidth: 280,
          height: "auto",
          borderRadius: theme.radius.md,
          boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
        }}
      />
    </div>
  );
}
