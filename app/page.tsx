"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { theme } from "@/lib/theme";

export default function HomePage() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createRoom = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not create room");
        return;
      }
      sessionStorage.setItem(
        `pictayo:${data.code}:hostToken`,
        data.hostToken,
      );
      router.push(`/room/${data.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create room");
    } finally {
      setCreating(false);
    }
  };

  return (
    <main
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: theme.spacing.page,
        maxWidth: 640,
        margin: "0 auto",
        width: "100%",
        gap: "1.5rem",
      }}
    >
      <div>
        <p
          style={{
            margin: 0,
            color: theme.colors.accent,
            fontWeight: 700,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            fontSize: "0.85rem",
          }}
        >
          Photobooth
        </p>
        <h1
          style={{
            margin: "0.35rem 0 0.75rem",
            fontSize: "clamp(2.5rem, 8vw, 3.75rem)",
            lineHeight: 1.05,
            letterSpacing: "-0.03em",
          }}
        >
          PicTayo
        </h1>
        <p
          style={{
            margin: 0,
            color: theme.colors.muted,
            fontSize: "1.1rem",
            lineHeight: 1.5,
            maxWidth: "32ch",
          }}
        >
          Four-cut strips with optional background cutout. Solo on one device,
          or share a room link for a synced two-player shoot.
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
        <Link
          href="/booth"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 48,
            padding: "0.75rem 1.25rem",
            borderRadius: theme.radius.md,
            background: theme.colors.accent,
            color: "#fff",
            fontWeight: 700,
            textDecoration: "none",
          }}
        >
          Start local booth
        </Link>
        <button
          type="button"
          onClick={() => void createRoom()}
          disabled={creating}
          style={{
            minHeight: 48,
            padding: "0.75rem 1.25rem",
            borderRadius: theme.radius.md,
            border: `1px solid ${theme.colors.border}`,
            background: theme.colors.surface,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {creating ? "Creating…" : "Create room"}
        </button>
      </div>

      {error && (
        <p style={{ color: theme.colors.danger, margin: 0 }}>{error}</p>
      )}

      <p style={{ color: theme.colors.muted, fontSize: "0.9rem", margin: 0 }}>
        No accounts. Images stay in your browser. Rooms need{" "}
        <code>MONGODB_URI</code> (see README).
      </p>
    </main>
  );
}
