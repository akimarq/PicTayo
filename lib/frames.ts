export type StripFrame = {
  id: string;
  label: string;
  /** Outer padding around the whole strip (px at export scale). */
  padding: number;
  /** Gap between stacked shots (px). */
  gap: number;
  /** Bottom caption band height (px). 0 = none. */
  captionHeight: number;
  borderColor: string;
  captionBg: string;
  captionColor: string;
  captionSize: number;
  captionTemplate: string;
};

/** Strip chrome templates — composeStrip reads these fields generically. */
export const frames: StripFrame[] = [
  {
    id: "classic",
    label: "Classic",
    padding: 28,
    gap: 16,
    captionHeight: 72,
    borderColor: "#FFFFFF",
    captionBg: "#FFFFFF",
    captionColor: "#1C1917",
    captionSize: 22,
    captionTemplate: "PicTayo · {date}",
  },
  {
    id: "photoism",
    label: "Photoism",
    padding: 12,
    gap: 8,
    captionHeight: 36,
    borderColor: "#FAFAF9",
    captionBg: "#FAFAF9",
    captionColor: "#57534E",
    captionSize: 14,
    captionTemplate: "{date}",
  },
  {
    id: "plain",
    label: "Plain",
    padding: 0,
    gap: 4,
    captionHeight: 0,
    borderColor: "#000000",
    captionBg: "#000000",
    captionColor: "#FFFFFF",
    captionSize: 12,
    captionTemplate: "",
  },
];

export const defaultFrameId = frames[0].id;

export function getFrame(id: string): StripFrame {
  return frames.find((f) => f.id === id) ?? frames[0];
}
