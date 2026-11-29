/** @jest-environment node */
import { darkColours, lightColours } from "./theme";

// WCAG's contrast ratio: how different two colours' brightness is, from 1 (the same) to
// 21 (black on white). Normal text needs at least 4.5 to be easy to read; large text and
// hint text at least 3.
function luminance(hex) {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// [text colour, background colour, smallest ratio allowed]
const PAIRS = [
  ["ink", "surface", 4.5],
  ["ink", "ground", 4.5],
  ["muted", "surface", 4.5],
  ["muted", "ground", 4.5],
  ["accent", "surface", 4.5], // links and "Change"
  ["good", "surface", 4.5], // money in, "left today"
  ["bad", "surface", 4.5], // warnings
  ["accent", "accentSoft", 4.5], // accent text on its pale background
  ["onAccent", "accent", 4.5], // text on filled buttons and chips
  ["onAccent", "good", 4.5],
  ["onAccent", "bad", 4.5],
  ["onAccent", "muted", 3], // the picked "Once" in the payment form
  ["onToast", "toast", 4.5],
  ["ink", "warnSoft", 4.5], // the backup banner
  ["bad", "warnSoft", 4.5], // "No category yet" on the import review
  ["placeholder", "surface", 3], // hint text in empty boxes
];

describe.each([
  ["light", lightColours],
  ["dark", darkColours],
])("the %s palette", (_, colours) => {
  test.each(PAIRS)("%s on %s is readable (at least %s : 1)", (text, background, smallest) => {
    expect(contrast(colours[text], colours[background])).toBeGreaterThanOrEqual(smallest);
  });
});

test("both palettes have exactly the same colour names, so no screen misses a colour", () => {
  expect(Object.keys(darkColours).sort()).toEqual(Object.keys(lightColours).sort());
  expect(darkColours.slices).toHaveLength(lightColours.slices.length);
});
