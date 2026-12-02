import Link from "next/link";
import { RoomBooth } from "@/components/RoomBooth";
import { theme } from "@/lib/theme";

type Props = { params: Promise<{ code: string }> };

export default async function RoomPage({ params }: Props) {
  const { code } = await params;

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
        }}
      >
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
          Shared booth
        </h1>
        <p style={{ margin: "0.35rem 0 0", color: theme.colors.muted }}>
          Host controls settings and the shutter. Guests follow along and each
          download their own strip.
        </p>
      </header>
      <RoomBooth code={code} />
    </main>
  );
}
