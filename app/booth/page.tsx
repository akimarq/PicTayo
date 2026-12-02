import Link from "next/link";
import { SoloBooth } from "@/components/SoloBooth";
import { theme } from "@/lib/theme";

export default function BoothPage() {
  return (
    <main
      style={{
        flex: 1,
        padding: theme.spacing.page,
        paddingBottom: "2.5rem",
      }}
    >
      <header
        style={{
          maxWidth: 720,
          margin: "0 auto 1.25rem",
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: "1rem",
        }}
      >
        <div>
          <Link
            href="/"
            style={{
              color: theme.colors.muted,
              textDecoration: "none",
              fontSize: "0.9rem",
            }}
          >
            ← PicTayo
          </Link>
          <h1 style={{ margin: "0.25rem 0 0", fontSize: "1.75rem" }}>
            Local booth
          </h1>
          <p style={{ margin: "0.35rem 0 0", color: theme.colors.muted }}>
            Allow the camera, pick a backdrop, start a 4-shot strip.
          </p>
        </div>
      </header>
      <SoloBooth />
    </main>
  );
}
