export type Backdrop =
  | { id: string; label: string; kind: "solid"; color: string }
  | { id: string; label: string; kind: "image"; src: string };

/** Selectable booth backdrops — add solids or drop images into public/backgrounds/. */
export const backgrounds: Backdrop[] = [
  { id: "teal", label: "Teal", kind: "solid", color: "#0F766E" },
  { id: "coral", label: "Coral", kind: "solid", color: "#F97316" },
  { id: "sky", label: "Sky", kind: "solid", color: "#38BDF8" },
  { id: "lavender", label: "Lavender", kind: "solid", color: "#A78BFA" },
  { id: "ink", label: "Ink", kind: "solid", color: "#1C1917" },
  { id: "cream", label: "Cream", kind: "solid", color: "#FEF3C7" },
  {
    id: "studio",
    label: "Studio",
    kind: "image",
    src: "/backgrounds/studio.svg",
  },
  {
    id: "gradient",
    label: "Gradient",
    kind: "image",
    src: "/backgrounds/gradient.svg",
  },
];

export const defaultBackgroundId = backgrounds[0].id;

export function getBackground(id: string): Backdrop {
  return backgrounds.find((b) => b.id === id) ?? backgrounds[0];
}
