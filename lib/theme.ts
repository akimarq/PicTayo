/** PicTayo visual tokens — edit here to restyle the app. */
export const theme = {
  colors: {
    background: "#F6F1EA",
    ink: "#1C1917",
    muted: "#78716C",
    accent: "#0F766E",
    accentHover: "#0D9488",
    surface: "#FFFFFF",
    border: "#E7E0D6",
    danger: "#B91C1C",
    flash: "#FFFFFF",
  },
  radius: {
    sm: "0.5rem",
    md: "0.75rem",
    lg: "1.25rem",
  },
  font: {
    display: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
    body: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
  },
  spacing: {
    page: "1.25rem",
    section: "1.5rem",
  },
} as const;

export type Theme = typeof theme;
