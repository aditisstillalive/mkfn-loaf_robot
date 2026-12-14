// Post: the flour cloud and airborne dust, window god rays, emission bloom, filmic tone map,
// warm grade, vignette and a whisper of grain. Works on the linear HDR frame in place.
import { W, H, project, type Frame } from "./render.ts";
import { hash2, noise2, smoothstep } from "./noise.ts";
import { BOARD } from "./scene.ts";
import { toWorld } from "./sdf.ts";

type Puff = { x: number; y: number; r: number; a: number; lit: number };

function rand(i: number, k: number) { return hash2(i * 7 + 3, k * 13 + 1); }

// Soft lit puffs composited over the frame, respecting depth loosely via the material buffer.
function puffs(f: Frame, list: Puff[]) {
  for (const p of list) {
    const x0 = Math.max(0, Math.floor(p.x - p.r)), x1 = Math.min(W - 1, Math.ceil(p.x + p.r));
    const y0 = Math.max(0, Math.floor(p.y - p.r)), y1 = Math.min(H - 1, Math.ceil(p.y + p.r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x - p.x) / p.r, dy = (y - p.y) / p.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const n = noise2(x * 0.03 + p.x, y * 0.03 + p.y) * 0.6 + noise2(x * 0.09, y * 0.09) * 0.4;
        const a = p.a * Math.pow(1 - d2, 1.6) * (0.45 + 0.75 * n);
        if (a <= 0.002) continue;
        // Lit from upper-left (key) with the window's warm back-light; shaded underside.
        const shade = 0.62 + 0.38 * smoothstep(0.6, -0.8, dx * 0.6 + dy * 0.8);
        const L = p.lit * shade;
        const i = (y * W + x) * 3;
        f.col[i] += (1.9 * L - f.col[i]) * a;
        f.col[i + 1] += (1.72 * L - f.col[i + 1]) * a;
        f.col[i + 2] += (1.45 * L - f.col[i + 2]) * a;
      }
    }
  }
}

// Steam curling up off the fresh loaf.
export function steam(f: Frame) {
  const [bx, by] = project(...toWorld(BOARD, 0.3, 0.4, 0.0));
  for (let k = 0; k < 4; k++) {
    const x0 = bx - 60 + k * 38 + rand(k, 30) * 12, len = 150 + rand(k, 31) * 90, ph = rand(k, 32) * 6;
    for (let s = 0; s < len; s += 2) {
      const t = s / len;
      const cx = x0 + Math.sin(t * 7 + ph) * 16 * (0.3 + t) + t * 25;
      const cy = by - 10 - s;
      const r = 5 + t * 16;
      const a = 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.3)) * (1 - t * 0.6);
      const xa = Math.max(0, Math.floor(cx - r)), xb = Math.min(W - 1, Math.ceil(cx + r));
      const ya = Math.max(0, Math.floor(cy - r)), yb = Math.min(H - 1, Math.ceil(cy + r));
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const d2 = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
        if (d2 >= 1) continue;
        const w = a * (1 - d2) * (1 - d2);
        const i = (y * W + x) * 3;
        f.col[i] += (1.7 - f.col[i]) * w; f.col[i + 1] += (1.6 - f.col[i + 1]) * w; f.col[i + 2] += (1.45 - f.col[i + 2]) * w;
      }
    }
  }
}

export function flourCloud(f: Frame) {
  const list: Puff[] = [];
  // Ground cloud kicked up around the feet, spreading to both sides.
  const [fx, fy] = project(0, 0.04, 0.18);
  for (let i = 0; i < 46; i++) {
    const side = rand(i, 1) < 0.5 ? -1 : 1;
    // Kept low and pushed out to the sides so the boots and apron stay crisp.
    const spread = 0.35 + 0.65 * Math.pow(rand(i, 2), 0.8);
    const x = fx + side * spread * 340;
    const y = fy + 8 - rand(i, 3) * 30 * (1 - spread * 0.5) + spread * 14;
    const r = 26 + rand(i, 4) * 42 * (1 - spread * 0.4);
    list.push({ x, y, r, a: 0.06 + 0.1 * (1 - spread), lit: 0.95 + 0.2 * rand(i, 5) });
  }
  // A poof bursting off the drooping end of the loaf as it slides.
  const [lx, ly] = project(...toWorld(BOARD, 0.55, -0.05, 0.05));
  for (let i = 0; i < 12; i++) {
    const a = rand(i, 8) * Math.PI * 2;
    const dist = rand(i, 9) * 55;
    list.push({ x: lx + 30 + Math.cos(a) * dist, y: ly + 10 + Math.sin(a) * dist * 0.7, r: 18 + rand(i, 10) * 26, a: 0.16, lit: 1.1 });
  }
  puffs(f, list);
  // Airborne flour motes, brightest where the window light catches them.
  for (let i = 0; i < 300; i++) {
    const x = fx + (rand(i, 20) - 0.5) * 860;
    const y = fy - Math.pow(rand(i, 21), 1.4) * 760;
    const r = 0.8 + rand(i, 22) * 2.2;
    // Motes live in the window light; they fade out over the dark foreground counter.
    const bright = 0.9 + 1.6 * rand(i, 23);
    const fade = smoothstep(H * 0.74, H * 0.6, y);
    if (fade <= 0) continue;
    const x0 = Math.floor(x - r - 1), y0 = Math.floor(y - r - 1);
    for (let yy = y0; yy <= y0 + 2 * r + 2; yy++) {
      for (let xx = x0; xx <= x0 + 2 * r + 2; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const d = Math.hypot(xx + 0.5 - x, yy + 0.5 - y);
        const a = smoothstep(r, r * 0.3, d) * 0.55 * fade;
        if (a <= 0) continue;
        const k = (yy * W + xx) * 3;
        f.col[k] += (bright * 1.6 - f.col[k]) * a;
        f.col[k + 1] += (bright * 1.45 - f.col[k + 1]) * a;
        f.col[k + 2] += (bright * 1.15 - f.col[k + 2]) * a;
      }
    }
  }
}

// Radial light shafts from the window.
export function godRays(f: Frame) {
  const [cx, cy] = project(-0.95, 1.3, -1.35);
  const S = 2, w = W / S, h = H / S;
  const src = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * S) * W + x * S;
    src[y * w + x] = f.glow[i] * f.glow[i];
  }
  const out = new Float32Array(w * h);
  const N = 40;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sx = x, sy = y, acc = 0, wt = 1;
    const ddx = (cx / S - x) / N * 0.85, ddy = (cy / S - y) / N * 0.85;
    for (let k = 0; k < N; k++) {
      sx += ddx; sy += ddy;
      const xi = sx | 0, yi = sy | 0;
      if (xi >= 0 && yi >= 0 && xi < w && yi < h) acc += src[yi * w + xi] * wt;
      wt *= 0.965;
    }
    out[y * w + x] = acc / N;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = out[(y >> 1) * w + (x >> 1)] * 0.55;
    const i = (y * W + x) * 3;
    f.col[i] += v * 1.0; f.col[i + 1] += v * 0.78; f.col[i + 2] += v * 0.5;
  }
}

function blur(buf: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(buf.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += buf[(y * w + Math.min(w - 1, Math.max(0, x))) * 3 + c];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 3 + c] = acc / (2 * r + 1);
        const a = Math.min(w - 1, x + r + 1), b = Math.max(0, x - r);
        acc += buf[(y * w + a) * 3 + c] - buf[(y * w + b) * 3 + c];
      }
    }
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + c];
      for (let y = 0; y < h; y++) {
        buf[(y * w + x) * 3 + c] = acc / (2 * r + 1);
        const a = Math.min(h - 1, y + r + 1), b = Math.max(0, y - r);
        acc += tmp[(a * w + x) * 3 + c] - tmp[(b * w + x) * 3 + c];
      }
    }
  }
}

export function bloom(f: Frame) {
  const S = 4, w = W / S, h = H / S;
  const small = new Float32Array(w * h * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, j = ((y >> 2) * w + (x >> 2)) * 3;
    for (let c = 0; c < 3; c++) {
      const v = f.emis[i + c] * 0.6 + Math.max(0, f.col[i + c] - 1.6) * 0.5;
      small[j + c] += v / (S * S);
    }
  }
  const wide = small.slice();
  blur(small, w, h, 3);
  blur(wide, w, h, 10);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // Bilinear upsample.
    const fx = (x + 0.5) / S - 0.5, fy = (y + 0.5) / S - 0.5;
    const x0 = Math.max(0, Math.floor(fx)), y0 = Math.max(0, Math.floor(fy));
    const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
    const tx = Math.min(1, Math.max(0, fx - x0)), ty = Math.min(1, Math.max(0, fy - y0));
    const i = (y * W + x) * 3;
    for (let c = 0; c < 3; c++) {
      const s = (b: Float32Array) =>
        (b[(y0 * w + x0) * 3 + c] * (1 - tx) + b[(y0 * w + x1) * 3 + c] * tx) * (1 - ty) +
        (b[(y1 * w + x0) * 3 + c] * (1 - tx) + b[(y1 * w + x1) * 3 + c] * tx) * ty;
      f.col[i + c] += s(small) * 0.6 + s(wide) * 0.35;
    }
  }
}

const aces = (x: number) => Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));

export function finish(f: Frame, exposure: number): Uint8Array {
  const out = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    const u = x / W - 0.5, v = y / H - 0.48;
    const vig = 1 - 0.9 * Math.pow(u * u + v * v, 1.0);
    for (let c = 0; c < 3; c++) {
      let t = aces(f.col[i + c] * exposure * vig);
      // Warm lift in the shadows, gentle S-curve.
      t = t + [0.03, 0.012, 0.0][c] * (1 - t) * (1 - t);
      t = Math.pow(t, 1 / 2.2);
      t = t + 0.06 * Math.sin((t - 0.5) * Math.PI) * (1 - Math.abs(t - 0.5) * 2) ;
      out[i + c] = Math.max(0, Math.min(255, Math.round(t * 255)));
    }
  }
  return out;
}
