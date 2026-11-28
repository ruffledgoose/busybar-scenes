// Renders the Material Design Icons (what Home Assistant shows) to 16x16 pixels for the bar.
//
//   npm run icons
//
// Writes:
//   icons/<pack>/<name>.xpm     the icon library: tiny XPM2 text files, one folder per icon pack. It is served by
//                               GitHub Pages and the app fetches icons from it on demand.
//                                 standard  every icon, white
//                                 color     only the COLORED icons below, each in a colour of its own
//                               The app falls back to "standard" for an icon a pack does not have.
//   src/images/mdi_<name>.png         the COLORED icons in white, shipped inside the app (instant, works offline)
//   src/images/mdi_color_<name>.png   the same in colour, for the color pack
//   src/mdi-icons.ts                  the list of icons that ship inside the app
//
// Run it after editing COLORED or updating @mdi/js.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import * as mdi from "@mdi/js";
import { Resvg } from "@resvg/resvg-js";

/** The colour pack: icons that ship with the app and the colour they are drawn in. Chosen for what scenes are usually about. */
const COLORED = {
  "palette": "#F5A25A",
  "lightbulb": "#FFD21E",
  "lightbulb-on": "#FFD21E",
  "lightbulb-off": "#8A93A3",
  "lamp": "#FFC94D",
  "ceiling-light": "#FFE27A",
  "sofa": "#E0A060",
  "television": "#5AA0FF",
  "movie-open": "#FF6B6B",
  "popcorn": "#FFD28A",
  "bed": "#8F9BFF",
  "sleep": "#8F9BFF",
  "weather-night": "#B8C0FF",
  "white-balance-sunny": "#FFC400",
  "weather-sunset": "#FF9A3C",
  "laptop": "#6CC4FF",
  "desk": "#D9A066",
  "coffee": "#C98B4B",
  "silverware-fork-knife": "#E8E8E8",
  "music": "#E060E0",
  "party-popper": "#FF5CA8",
  "power": "#FF5A4F",
  "home": "#18BCF2",
  "exit-run": "#7EE08A",
  "book-open-variant": "#E6B450",
  "gamepad-variant": "#9A7BFF",
  "fire": "#FF7A2E",
  "heart": "#FF4D6D",
  "star": "#FFD21E",
  "lock": "#B0B8C8",
  "shield-home": "#3DDC84",
  "flower": "#FF7EB6",
  "snowflake": "#8ADCFF",
};
const WHITE = "#FFFFFF";

const PACKS = ["standard", "color"];

/** The colour of an icon in a pack, or null when the pack does not contain it. */
function colorFor(icon, pack) {
  if (pack === "standard") return WHITE;
  return COLORED[icon.name] ?? null;
}

/** Alpha steps of the XPM files; "." is fully transparent. */
const LEVELS = [0.2, 0.4, 0.6, 0.8, 1.0];

const meta = createRequire(import.meta.url)("@mdi/svg/meta.json");
const camel = (n) => "mdi" + n.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("");
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const h2 = (n) => Math.round(n).toString(16).padStart(2, "0");

function render(pathData, color) {
  // The icon grid is 24x24 with a 2 px margin; cropping it uses the 16 px better.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 20 20"><path d="${pathData}" fill="${color}"/></svg>`;
  return new Resvg(svg, { fitTo: { mode: "width", value: 16 }, font: { loadSystemFonts: false } }).render();
}

/** XPM2 text for the bar's xpmbitmap element: the icon's colour at five opacities over black. */
function xpm(image, color) {
  const [r, g, b] = hex(color);
  const lines = ["! XPM2", `${image.width} ${image.height} ${LEVELS.length + 1} 1`, ". c none"];
  LEVELS.forEach((a, i) => lines.push(`${i + 1} c #${h2(r * a)}${h2(g * a)}${h2(b * a)}`));
  const px = image.pixels;
  for (let y = 0; y < image.height; y++) {
    let row = "";
    for (let x = 0; x < image.width; x++) {
      const a = px[(y * image.width + x) * 4 + 3] / 255;
      if (a < 0.1) row += ".";
      else {
        let best = 0;
        for (let i = 1; i < LEVELS.length; i++) if (Math.abs(LEVELS[i] - a) < Math.abs(LEVELS[best] - a)) best = i;
        row += String(best + 1);
      }
    }
    lines.push(row);
  }
  return lines.join("\n") + "\n";
}

rmSync("icons", { recursive: true, force: true });
for (const pack of PACKS) mkdirSync(`icons/${pack}`, { recursive: true });
mkdirSync("src/images", { recursive: true });
for (const f of readdirSync("src/images")) if (f.startsWith("mdi_")) rmSync(`src/images/${f}`);

let count = 0;
for (const icon of meta) {
  const pathData = mdi[camel(icon.name)];
  if (typeof pathData !== "string") {
    console.warn(`no path for ${icon.name}`);
    continue;
  }
  // Home Assistant may still use an old name of an icon, so every alias gets the same file.
  for (const pack of PACKS) {
    const color = colorFor(icon, pack);
    if (color === null) continue;
    const data = xpm(render(pathData, color), color);
    for (const name of [icon.name, ...icon.aliases]) {
      writeFileSync(`icons/${pack}/${name}.xpm`, data);
      count++;
    }
  }
}

const core = Object.keys(COLORED).sort();
for (const name of core) {
  const pathData = mdi[camel(name)];
  if (!pathData) throw new Error(`unknown icon: ${name}`);
  const file = name.replace(/-/g, "_");
  writeFileSync(`src/images/mdi_${file}.png`, render(pathData, WHITE).asPng());
  writeFileSync(`src/images/mdi_color_${file}.png`, render(pathData, COLORED[name]).asPng());
}
writeFileSync(
  "src/mdi-icons.ts",
  `// Generated by scripts/mdi-icons.mjs; do not edit. Icons shipped inside the app as images/mdi_<name>.png.\nexport const MDI_ICONS: ReadonlySet<string> = new Set(${JSON.stringify(core)});\n`,
);
console.log(`${count} library files (icons and aliases, all packs), ${core.length} core icons`);
