// Renders the app icons (PNG) from one SVG with a local headless Chrome/Edge.
// Run: npm run icons   (only needed when the icon design changes)
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const BROWSERS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const browser = BROWSERS.find((p) => existsSync(p));
if (!browser) throw new Error("No Chrome/Edge found. Set CHROME_PATH.");

/** The mark: a coin with "K" bursting out of a manga panel. `inset` shrinks
 *  the artwork into the maskable safe zone; `round` gives the panel corners. */
function svg({ round, inset }) {
  const s = 512;
  const pad = inset;
  const lines = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    const r1 = 150, r2 = 400;
    return `<line x1="${256 + Math.cos(a) * r1}" y1="${256 + Math.sin(a) * r1}" x2="${256 + Math.cos(a) * r2}" y2="${256 + Math.sin(a) * r2}"/>`;
  }).join("");
  const scale = (s - pad * 2) / s;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}">
  <defs>
    <pattern id="tone" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.6" fill="#ffffff" fill-opacity=".22"/><circle cx="12" cy="12" r="2.6" fill="#ffffff" fill-opacity=".22"/></pattern>
    <clipPath id="panel"><rect x="0" y="0" width="${s}" height="${s}" rx="${round}"/></clipPath>
  </defs>
  <g clip-path="url(#panel)">
    <rect width="${s}" height="${s}" fill="#5b4bff"/>
    <rect width="${s}" height="${s}" fill="url(#tone)"/>
    <g stroke="#14121f" stroke-opacity=".35" stroke-width="7" stroke-linecap="round">${lines}</g>
  </g>
  <g transform="translate(${pad} ${pad}) scale(${scale})">
    <circle cx="270" cy="270" r="150" fill="#14121f"/>
    <circle cx="256" cy="256" r="150" fill="#ffd84d" stroke="#14121f" stroke-width="16"/>
    <circle cx="256" cy="256" r="112" fill="none" stroke="#14121f" stroke-width="8" stroke-dasharray="2 18" stroke-linecap="round"/>
    <text x="252" y="318" text-anchor="middle" font-family="Arial Black, Segoe UI Black, Impact, sans-serif" font-weight="900" font-style="italic" font-size="190" fill="#14121f">K</text>
    <path d="M410 90c4 30 14 40 44 44-30 4-40 14-44 44-4-30-14-40-44-44 30-4 40-14 44-44Z" fill="#ff8fd6" stroke="#14121f" stroke-width="7" stroke-linejoin="round"/>
    <path d="M110 380c3 20 9 26 29 29-20 3-26 9-29 29-3-20-9-26-29-29 20-3 26-9 29-29Z" fill="#ffffff" stroke="#14121f" stroke-width="6" stroke-linejoin="round"/>
  </g>
  ${round ? `<rect x="6" y="6" width="${s - 12}" height="${s - 12}" rx="${round - 6}" fill="none" stroke="#14121f" stroke-width="12"/>` : ""}
</svg>`;
}

const out = resolve("public");
const tmp = mkdtempSync(join(tmpdir(), "kas-icons-"));

function render(name, size, opts) {
  const html = join(tmp, `${name}.html`);
  writeFileSync(
    html,
    `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg(opts)}</body></html>`,
  );
  execFileSync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--default-background-color=00000000",
    `--window-size=${size},${size}`,
    `--screenshot=${join(out, name)}`,
    pathToFileURL(html).href,
  ], { stdio: "ignore" });
  console.log("wrote", name);
}

render("icon-512.png", 512, { round: 112, inset: 40 });
render("icon-192.png", 192, { round: 112, inset: 40 });
render("icon-maskable-512.png", 512, { round: 0, inset: 96 });
render("apple-touch-icon.png", 180, { round: 0, inset: 56 });
writeFileSync(join(out, "favicon.svg"), svg({ round: 112, inset: 40 }));
console.log("wrote favicon.svg");
rmSync(tmp, { recursive: true, force: true });
