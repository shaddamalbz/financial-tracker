/* ==========================================================================
   Manga SFX bursts, ported from the design system playground.
   Lettering is live text in a web font, clouds and sparkles are tiny inline
   SVGs, focus lines are SVG strokes. Randomized per burst so no two look the
   same. Skipped entirely under prefers-reduced-motion or when the user
   turned effects off in Settings.
   ========================================================================== */

export type BurstKind = "save" | "income" | "transfer" | "sweep" | "delete" | "tap";

const SFX: Record<BurstKind, string[]> = {
  save: ["ドン!", "ドドン!"],
  income: ["キラッ!", "キラキラ!"],
  transfer: ["シュッ!", "シュン!"],
  sweep: ["ドドン!"],
  delete: ["ポイ!"],
  tap: ["ポン", "ポン!"],
};

/* Only these glyphs are requested from Google Fonts (&text=), so the
   Japanese display font costs a few KB. The service worker caches it. */
const FONT_TEXT = "ドンポキラッシュイ!";
let fontRequested = false;
let enabled = true;

export function setBurstsEnabled(on: boolean) {
  enabled = on;
  if (on) loadMangaFont();
}

function loadMangaFont() {
  if (fontRequested) return;
  fontRequested = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap&text=${encodeURIComponent(FONT_TEXT)}`;
  document.head.append(link);
}

const SVG_NS = "http://www.w3.org/2000/svg";
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

const CLOUD: [number, number, number][] = [
  [8, 13, 6],
  [15, 11, 7],
  [11, 7, 5.5],
];
const CLOUD_SVG = `<svg viewBox="0 0 24 20">${CLOUD.map(([cx, cy, r]) => `<circle class="mg-cloud-line" cx="${cx}" cy="${cy}" r="${r}"/>`).join("")}${CLOUD.map(
  ([cx, cy, r]) => `<circle class="mg-cloud-fill" cx="${cx}" cy="${cy}" r="${r}"/>`,
).join("")}</svg>`;
const SPARK_SVG = `<svg viewBox="-2 -2 28 28"><path d="M12 0C13 8 16 11 24 12 16 13 13 16 12 24 11 16 8 13 0 12 8 11 11 8 12 0Z"/></svg>`;

let layer: HTMLElement | null = null;
function getLayer() {
  if (!layer || !layer.isConnected) {
    layer = document.createElement("div");
    layer.className = "mg-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
  }
  return layer;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: Element) {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

/** Burst from an element (a button, the + button, a card). */
export function burst(target: Element | null | undefined, kind: BurstKind) {
  if (!target || !enabled) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = target.getBoundingClientRect();
  if (r.width === 0) return;
  const fx = el("div", "mg-fx", getLayer());
  fx.style.left = `${r.left + r.width / 2}px`;
  fx.style.top = `${r.top + r.height / 2}px`;

  const big = kind === "save" || kind === "income" || kind === "sweep";
  const particles = big ? 8 : 5;
  const anims: Animation[] = [];

  // 1. Squash and stretch the target itself
  if (target instanceof HTMLElement) {
    target.animate([{ scale: "1" }, { scale: "1.1 0.86" }, { scale: "0.95 1.06" }, { scale: "1" }], { duration: 340, easing: "ease-out" });
  }

  // 2. Focus lines around the target
  const rx = Math.min(r.width / 2, 120) + 8;
  const ry = Math.min(r.height / 2, 60) + 8;
  const w = (rx + 26) * 2;
  const h = (ry + 26) * 2;
  const lines = document.createElementNS(SVG_NS, "svg");
  lines.setAttribute("class", "mg-lines");
  lines.setAttribute("width", String(w));
  lines.setAttribute("height", String(h));
  lines.setAttribute("viewBox", `${-w / 2} ${-h / 2} ${w} ${h}`);
  const n = big ? 14 : 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.15, 0.15);
    const len = rand(8, 18);
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", String(Math.cos(a) * rx));
    line.setAttribute("y1", String(Math.sin(a) * ry));
    line.setAttribute("x2", String(Math.cos(a) * (rx + len)));
    line.setAttribute("y2", String(Math.sin(a) * (ry + len)));
    lines.append(line);
  }
  fx.append(lines);
  anims.push(
    lines.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.8)", opacity: 1 },
        { transform: "translate(-50%, -50%) scale(1.15)", opacity: 0 },
      ],
      { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" },
    ),
  );

  // 3. Lettering: overshoots in, settles, drifts up and fades
  const sfx = el("span", `mg-sfx${big ? " mg-sfx-big" : ""}${kind === "income" ? " mg-sfx-gold" : ""}`, fx);
  sfx.textContent = pick(SFX[kind]);
  const tilt = rand(4, 14) * (Math.random() < 0.7 ? -1 : 1);
  const lift = Math.min(r.height / 2, 40) + 4;
  const at = (dy: number, s: number, rot: number) => `translate(-50%, calc(-100% - ${lift + dy}px)) rotate(${rot}deg) scale(${s})`;
  anims.push(
    sfx.animate(
      [
        { transform: at(-10, 0.2, tilt - 25), opacity: 0 },
        { transform: at(4, 1.25, tilt), opacity: 1, offset: 0.16 },
        { transform: at(0, 0.95, tilt), offset: 0.28 },
        { transform: at(2, 1, tilt), offset: 0.4 },
        { transform: at(8, 1, tilt), opacity: 1, offset: 0.78 },
        { transform: at(16, 0.92, tilt), opacity: 0 },
      ],
      { duration: 950, fill: "both" },
    ),
  );

  // 4. Dust clouds from the bottom edge
  const bw = Math.min(r.width, 200);
  for (let i = 0; i < particles; i++) {
    const side = i % 2 ? 1 : -1;
    const puff = el("div", "mg-puff", fx);
    puff.innerHTML = CLOUD_SVG;
    puff.style.width = `${rand(14, 26)}px`;
    const x = side * rand(bw * 0.1, bw / 2);
    const y = Math.min(r.height / 2, 40) - 2;
    const dx = side * rand(18, 46);
    const dy = rand(-6, 14);
    const pos = (px: number, py: number, s: number) => `translate(${px}px, ${py}px) translate(-50%, -50%) scale(${s})`;
    anims.push(
      puff.animate(
        [
          { transform: pos(x, y, 0.3), easing: "cubic-bezier(.2,.8,.3,1)" },
          { transform: pos(x + dx * 0.75, y + dy * 0.75, 1), offset: 0.35 },
          { transform: pos(x + dx, y + dy, 0.6), opacity: 1, offset: 0.75 },
          { transform: pos(x + dx * 1.05, y + dy * 1.05, 0.2), opacity: 0 },
        ],
        { duration: rand(600, 820), delay: rand(0, 60), fill: "both" },
      ),
    );
  }

  // 5. Sparkles (lots of them for income: payday is a celebration)
  const sparks = kind === "income" ? 8 : Math.round(particles / 3);
  for (let i = 0; i < sparks; i++) {
    const spark = el("div", i % 2 ? "mg-spark mg-spark-alt" : "mg-spark", fx);
    spark.innerHTML = SPARK_SVG;
    spark.style.width = `${rand(10, 18)}px`;
    const x = (i % 2 ? 1 : -1) * rand(bw / 2 - 4, bw / 2 + 24);
    const y = -rand(Math.min(r.height / 2, 40), Math.min(r.height / 2, 40) + 30);
    const pos = (s: number, rot: number) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s}) rotate(${rot}deg)`;
    anims.push(
      spark.animate([{ transform: pos(0, 0) }, { transform: pos(1.2, 45), offset: 0.4 }, { transform: pos(0, 90) }], {
        duration: 600,
        delay: 80 + i * 70,
        easing: "ease-out",
        fill: "both",
      }),
    );
  }

  Promise.allSettled(anims.map((a) => a.finished)).then(() => fx.remove());
}
