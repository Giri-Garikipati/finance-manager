// Draws the app icon from shapes and saves every PNG the app needs into assets/.
// Run it again after changing the drawing:   npm run icons
//
// The drawing is SVG: text that describes shapes (rectangles, circles), which resvg turns
// into PNG pictures. The mark is three rising bars (money growing) and a coin.
import { Resvg } from "@resvg/resvg-js";
import { writeFileSync } from "node:fs";

const BLUE = "#2D4BA8"; // the app's accent colour (theme.js)
const WHITE = "#FFFFFF";
const SIZE = 1024; // Expo makes all the smaller sizes from these

// The mark, drawn on a 1024 × 1024 grid with its middle at (512, 512).
// A coin with a ring cut out of it (fill-rule evenodd: the ring between the two inner
// circles stays empty, so the background shows through, even in the one-colour icon).
const MARK = `
  <rect x="282" y="520" width="120" height="180" rx="28" />
  <rect x="452" y="420" width="120" height="280" rx="28" />
  <rect x="622" y="300" width="120" height="400" rx="28" />
  <path fill-rule="evenodd" d="
    M 280 360 a 72 72 0 1 0 144 0 a 72 72 0 1 0 -144 0 Z
    M 299 360 a 53 53 0 1 0 106 0 a 53 53 0 1 0 -106 0 Z
    M 313 360 a 39 39 0 1 0 78 0 a 39 39 0 1 0 -78 0 Z" />`;
// The mark spans x 280–742 and y 288–700, so its middle is (511, 494).

/** An SVG picture: optional background colour, the mark in `colour`, made `scale` times as big. */
function svg({ background, colour, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  ${background ? `<rect width="${SIZE}" height="${SIZE}" fill="${background}" />` : ""}
  <g fill="${colour}" transform="translate(512 512) scale(${scale}) translate(-511 -494)">${MARK}</g>
</svg>`;
}

function save(file, picture, width = SIZE) {
  const png = new Resvg(picture, { fitTo: { mode: "width", value: width } }).render().asPng();
  writeFileSync(new URL(`../assets/${file}`, import.meta.url), png);
  console.log(`assets/${file}`);
}

// The usual square icon (iPhone and the web): blue all over, the mark filling most of it.
save("icon.png", svg({ background: BLUE, colour: WHITE, scale: 1.05 }));
save("favicon.png", svg({ background: BLUE, colour: WHITE, scale: 1.05 }), 48);

// Android "adaptive" icons: each phone cuts the icon into its own shape (circle, rounded
// square...), so only the middle two thirds are sure to show. The mark stays inside that.
// The blue background is a colour in app.json, not a picture.
save("android-icon-foreground.png", svg({ colour: WHITE, scale: 0.72 }));
// For Android's "themed icons": one colour, which the phone repaints to match your wallpaper.
save("android-icon-monochrome.png", svg({ colour: WHITE, scale: 0.72 }));

// The picture in the middle of the screen while the app opens (on the blue from app.json).
save("splash-icon.png", svg({ colour: WHITE, scale: 1 }));
