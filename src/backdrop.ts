// The kitchen behind Biscuit, painted out of focus on the back wall (z = WALL_Z): a sunny window,
// a tiled backsplash, a shelf of jars and hanging copper pans. Every edge is a wide smoothstep, which is
// what a shallow depth of field does to it. Also the butcher-block counter's albedo and flour layer.
import { smoothstep, fbm2, noise2, hash2 } from "./noise.ts";

export const WALL_Z = -1.35;
export let BG_R = 0, BG_G = 0, BG_B = 0, BG_GLOW = 0;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Soft rectangle coverage with blur width s.
function softRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number, s: number): number {
  return smoothstep(-s, s, x - x0) * smoothstep(-s, s, x1 - x) * smoothstep(-s, s, y - y0) * smoothstep(-s, s, y1 - y);
}
function softDisc(x: number, y: number, cx: number, cy: number, r: number, s: number): number {
  const d = Math.hypot(x - cx, y - cy) - r;
  return smoothstep(s, -s, d);
}

// Jars on the shelf: x position, width, height, colour.
const JARS: [number, number, number, number, number, number][] = [
  [0.32, 0.075, 0.2, 0.85, 0.55, 0.25],
  [0.5, 0.06, 0.14, 0.55, 0.62, 0.38],
  [0.66, 0.08, 0.24, 0.9, 0.82, 0.6],
  [0.84, 0.065, 0.17, 0.75, 0.35, 0.22],
  [1.0, 0.07, 0.21, 0.92, 0.7, 0.4],
  [1.17, 0.06, 0.15, 0.5, 0.55, 0.6],
];

export function wall(x: number, y: number): void {
  // Warm plaster.
  let r = 0.46, g = 0.28, b = 0.17;
  const plaster = 0.92 + 0.08 * fbm2(x * 3, y * 3, 3);
  r *= plaster; g *= plaster; b *= plaster;
  // Light pool from the window washing across the wall.
  const pool = Math.exp(-((x + 0.7) ** 2) / 0.6 - ((y - 1.0) ** 2) / 0.8);
  r += 0.55 * pool; g += 0.36 * pool; b += 0.16 * pool;
  let glow = 0;
  // Tiled backsplash below the shelf line.
  const tile = 1 - smoothstep(0.5, 0.58, y);
  if (tile > 0) {
    const gx = Math.abs(((x / 0.16) % 1 + 1) % 1 - 0.5), gy = Math.abs(((y / 0.11) % 1 + 1) % 1 - 0.5);
    const grout = smoothstep(0.38, 0.5, Math.max(gx, gy));
    const tr = mix(0.62, 0.36, grout), tg = mix(0.46, 0.26, grout), tb = mix(0.32, 0.18, grout);
    r = mix(r, tr * (0.9 + pool * 0.6), tile); g = mix(g, tg * (0.9 + pool * 0.5), tile); b = mix(b, tb * (0.9 + pool * 0.3), tile);
  }
  // Window: bright morning sky, sun-blown glass, soft mullions.
  const win = softRect(x, y, -1.45, 0.72, -0.42, 1.78, 0.05);
  if (win > 0) {
    const mull = Math.max(softRect(x, y, -0.97, 0.7, -0.9, 1.8, 0.03), softRect(x, y, -1.5, 1.22, -0.4, 1.28, 0.03));
    const sky = 1 - (y - 0.72) / 1.1;
    // Kept a notch below blown-out so the peel's end reads against it.
    let wr = 3.0 + 0.8 * sky, wg = 2.4 + 0.55 * sky, wb = 1.5 + 0.2 * sky;
    // Distant blurry tree shapes through the glass.
    const tree = smoothstep(0.45, 0.7, fbm2(x * 2.2 + 3, y * 2.2, 3)) * smoothstep(1.5, 1.0, y);
    wr = mix(wr, 1.6, tree * 0.5); wg = mix(wg, 1.7, tree * 0.5); wb = mix(wb, 0.8, tree * 0.5);
    const fr = 0.5, fg = 0.38, fb = 0.28;
    wr = mix(wr, fr, mull); wg = mix(wg, fg, mull); wb = mix(wb, fb, mull);
    r = mix(r, wr, win); g = mix(g, wg, win); b = mix(b, wb, win);
    glow = win * (1 - mull) * (1 - tree * 0.5);
  }
  // Window frame and sill.
  const sill = softRect(x, y, -1.52, 0.64, -0.36, 0.73, 0.03);
  r = mix(r, 1.05, sill); g = mix(g, 0.9, sill); b = mix(b, 0.72, sill);
  // A little potted herb on the sill.
  const pot = softRect(x, y, -0.78, 0.72, -0.62, 0.86, 0.025);
  r = mix(r, 0.62, pot); g = mix(g, 0.3, pot); b = mix(b, 0.18, pot);
  const leaves = softDisc(x, y, -0.7, 0.95, 0.11, 0.04) * (0.6 + 0.4 * noise2(x * 30, y * 30));
  r = mix(r, 0.3, leaves); g = mix(g, 0.5, leaves); b = mix(b, 0.18, leaves);
  // Shelf with jars on the right.
  const shelf = softRect(x, y, 0.15, 1.22, 1.6, 1.27, 0.02);
  for (const j of JARS) {
    const c = softRect(x, y, j[0] - j[1], 1.27, j[0] + j[1], 1.27 + j[2], 0.025);
    if (c > 0) {
      const lid = softRect(x, y, j[0] - j[1] * 0.8, 1.27 + j[2] - 0.035, j[0] + j[1] * 0.8, 1.27 + j[2] + 0.02, 0.02);
      const hl = 0.25 * smoothstep(0.6, 0.0, Math.abs(x - (j[0] - j[1] * 0.45)) / (j[1] * 0.3));
      r = mix(r, mix(j[3] + hl, 0.55, lid), c); g = mix(g, mix(j[4] + hl, 0.42, lid), c); b = mix(b, mix(j[5] + hl, 0.3, lid), c);
    }
  }
  r = mix(r, 0.48, shelf); g = mix(g, 0.3, shelf); b = mix(b, 0.18, shelf);
  const shelfShadow = softRect(x, y, 0.15, 1.12, 1.6, 1.22, 0.06) * 0.25;
  r *= 1 - shelfShadow; g *= 1 - shelfShadow; b *= 1 - shelfShadow;
  // Copper pans hanging on a rail, catching the light.
  for (let i = 0; i < 3; i++) {
    // Hung off to the right, out from behind the loaf and its steam.
    const cx = 1.02 + i * 0.32, cy = 1.72 - (i % 2) * 0.06, rad = 0.12 - i * 0.012;
    const pan = softDisc(x, y, cx, cy, rad, 0.03);
    const handle = softRect(x, y, cx - 0.018, cy + rad - 0.02, cx + 0.018, cy + rad + 0.16, 0.02);
    const cov = Math.max(pan, handle);
    if (cov > 0) {
      const spec = Math.exp(-(((x - cx + rad * 0.35) ** 2) + ((y - cy - rad * 0.35) ** 2)) / 0.003);
      r = mix(r, 0.6 + 1.1 * spec, cov); g = mix(g, 0.3 + 0.7 * spec, cov); b = mix(b, 0.14 + 0.3 * spec, cov);
      glow = Math.max(glow, spec * pan * 0.25);
    }
  }
  // Bokeh: warm out-of-focus highlights (fairy lights around the window).
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const bx = -1.5 + 1.15 * t + 0.03 * (hash2(i, 5) - 0.5);
    const by = 1.86 - 0.12 * Math.sin(t * Math.PI) + 0.05 * (hash2(i, 9) - 0.5);
    const k = softDisc(x, y, bx, by, 0.035 + 0.02 * hash2(i, 3), 0.008) * 0.8;
    if (k > 0) { r += k * 1.9; g += k * 1.4; b += k * 0.6; glow = Math.max(glow, k * 0.4); }
  }
  BG_R = r; BG_G = g; BG_B = b; BG_GLOW = glow;
}

// Butcher-block counter top albedo at (x, z); FLOUR_COV is the flour layer on it.
export let CT_R = 0, CT_G = 0, CT_B = 0, FLOUR_COV = 0;
export function counter(x: number, z: number): void {
  const plank = Math.floor((x + 5) / 0.13);
  const tint = hash2(plank, 7);
  const grain = fbm2(x * 40 + plank * 3, z * 4, 3);
  let r = 0.36 + 0.08 * tint, g = 0.2 + 0.05 * tint, b = 0.1 + 0.03 * tint;
  const s = 0.82 + 0.3 * grain;
  r *= s; g *= s; b *= s;
  const seam = smoothstep(0.004, 0.0, Math.abs(((x + 5) % 0.13) - 0.0005));
  r *= 1 - seam * 0.5; g *= 1 - seam * 0.5; b *= 1 - seam * 0.5;
  // Flour: a dusty halo around Biscuit's feet, a trail toward the bag, scattered pinches.
  const n = fbm2(x * 7, z * 7, 4);
  const halo = Math.exp(-((x * x) / 0.22 + ((z - 0.05) ** 2) / 0.14));
  const trail = Math.exp(-(((x + 0.3) ** 2) / 0.12 + ((z + 0.15) ** 2) / 0.05));
  let cov = smoothstep(0.3, 0.8, (halo * 0.9 + trail * 0.8) * (0.45 + n)) * (0.75 + 0.25 * noise2(x * 70, z * 70));
  // Flour handprint: a mitten palm and three stubby fingers, near the front.
  const hx = x - 0.46, hz = z - 0.3;
  const palm = Math.hypot(hx, hz * 1.1) - 0.05;
  let fing = 1;
  for (let k = -1; k <= 1; k++) {
    const fx = hx - k * 0.035, fz = hz + 0.075;
    fing = Math.min(fing, Math.hypot(fx * 1.5, fz) - 0.03);
  }
  const print = smoothstep(0.006, -0.004, Math.min(palm, fing)) * (0.7 + 0.3 * noise2(x * 60, z * 60));
  cov = Math.max(cov, print * 0.9);
  CT_R = r; CT_G = g; CT_B = b; FLOUR_COV = cov;
}
