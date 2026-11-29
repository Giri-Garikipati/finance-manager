// The app's colours and spacing in one place, so every screen looks the same.
// Two palettes with exactly the same colour names: light, and dark. Screens never use a
// palette directly: they ask for the one in use with useColours() or useStyles(), so the
// whole app changes when you switch (see appearance/ThemeProvider.js).
import { createContext, useContext, useMemo } from "react";

export const lightColours = {
  ground: "#F3F5F7", // screen background
  surface: "#FFFFFF", // cards
  ink: "#14202B", // main text
  muted: "#52606D", // secondary text
  placeholder: "#8794A1", // hint text inside an empty box, lighter than real text
  line: "#DCE2E8", // borders
  accent: "#2D4BA8", // buttons, active tab, money out
  accentSoft: "#E1E7F7", // pale accent behind accent text
  good: "#0F6B5E", // money in
  bad: "#B4480C", // warnings
  onAccent: "#FFFFFF", // text on a filled accent, good or bad button
  toast: "#14202B", // the little message at the top
  onToast: "#FFFFFF",
  warnSoft: "#FDF1E9", // the backup banner
  warnLine: "#F2C9AE",
  backdrop: "rgba(20, 32, 43, 0.4)", // dims the screen behind a pop-up box
  purple: "#7C3AED", // subscriptions in charts
  teal: "#0E7490", // tags in charts
  slices: ["#2D4BA8", "#0F6B5E", "#C2410C", "#7C3AED", "#B45309", "#0E7490"], // the donut's categories
  sliceOther: "#94A3B8", // "Everything else" in the donut
  // The month bar on "Safe to spend today".
  barSpent: "#A3ACB9",
  barDue: "#E39B2D",
  barAside: "#7C3AED",
  barToday: "#2E9C84",
  barSpentToday: "#0F6B5E",
  barLater: "#A8DACF",
};

// Deep blue-grey instead of pure black (easier on the eyes), with lighter accent colours
// so they stay readable on dark. Filled buttons get dark text on the lighter colours.
export const darkColours = {
  ground: "#0E1318",
  surface: "#182029",
  ink: "#E6EBF0",
  muted: "#A0ACB8",
  placeholder: "#7A8795",
  line: "#2B3540",
  accent: "#8AA4FF",
  accentSoft: "#22305A",
  good: "#4CC9AE",
  bad: "#FF9A5C",
  onAccent: "#0B1020",
  toast: "#E6EBF0",
  onToast: "#0E1318",
  warnSoft: "#33231A",
  warnLine: "#6B4126",
  backdrop: "rgba(0, 0, 0, 0.6)",
  purple: "#A78BFA",
  teal: "#22D3EE",
  slices: ["#8AA4FF", "#4CC9AE", "#FB923C", "#A78BFA", "#FBBF24", "#22D3EE"],
  sliceOther: "#64748B",
  barSpent: "#5B6673",
  barDue: "#F0A640",
  barAside: "#A78BFA",
  barToday: "#2E9C84",
  barSpentToday: "#7BE0C8",
  barLater: "#1F5C50",
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const radius = 12;

// The palette in use right now. ThemeProvider fills it in; light until then.
export const ThemeContext = createContext({ colours: lightColours, scheme: "light" });

/** The colours in use right now (light or dark), for colours outside a style sheet. */
export function useColours() {
  return useContext(ThemeContext).colours;
}

/**
 * A screen's styles, built from the colours in use: makeStyles(colours) returns a
 * StyleSheet. Built again only when the colours change (you switch light or dark).
 */
export function useStyles(makeStyles) {
  const colours = useColours();
  return useMemo(() => makeStyles(colours), [colours, makeStyles]);
}

/** A colour from a choice list: a palette name like "accent", or a colour like "#7C3AED". */
export function paletteColour(colours, colour) {
  return colours[colour] ?? colour;
}
