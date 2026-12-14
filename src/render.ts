// Raymarch renderer: camera, sphere tracing, normals, soft shadows, ambient occlusion and the
// three-light kitchen rig (warm key from front-left, window rim from behind, cool fill), then
// adaptive 4x supersampling on silhouette pixels. Writes linear HDR colour plus an emission buffer
// (for bloom) and a window-glow mask (for god rays).
import { map, MAT, M, BOUNDS } from "./scene.ts";
import { surface, AR, AG, AB, SPEC, POW, METAL, SSS, SHEEN, ER, EG, EB, FLOUR } from "./materials.ts";
import { wall, counter, BG_R, BG_G, BG_B, BG_GLOW, CT_R, CT_G, CT_B, FLOUR_COV, WALL_Z } from "./backdrop.ts";

export const W = 1024, H = 1024;

// ---- camera ----
const CAM = [0.12, 0.84, 2.85];
const TGT = [0.0, 0.8, 0.0];
const TAN = 0.335;
const fw = norm(TGT[0] - CAM[0], TGT[1] - CAM[1], TGT[2] - CAM[2]);
const rt = norm(-fw[2], 0, fw[0]);
const up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];

function norm(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

export function project(x: number, y: number, z: number): [number, number] {
  const dx = x - CAM[0], dy = y - CAM[1], dz = z - CAM[2];
  const f = dx * fw[0] + dy * fw[1] + dz * fw[2];
  const u = (dx * rt[0] + dy * rt[1] + dz * rt[2]) / (f * TAN);
  const v = (dx * up[0] + dy * up[1] + dz * up[2]) / (f * TAN);
  return [(u + 1) * 0.5 * W, (1 - v) * 0.5 * H];
}

// ---- lights ----
const KEY = norm(-0.55, 0.72, 0.6), KEYC = [2.1, 1.72, 1.3];
const RIM = norm(-0.55, 0.42, -0.75), RIMC = [2.3, 1.6, 0.9];
const FIL = norm(0.85, 0.2, 0.5), FILC = [0.32, 0.38, 0.55];
const WIN = norm(-0.5, 0.38, -0.8);

function env(dx: number, dy: number, dz: number): [number, number, number] {
  const t = dy * 0.5 + 0.5;
  let r = 0.35 + 0.35 * t, g = 0.24 + 0.3 * t, b = 0.15 + 0.24 * t;
  const w = Math.max(0, dx * WIN[0] + dy * WIN[1] + dz * WIN[2]);
  const k = Math.max(0, dx * KEY[0] + dy * KEY[1] + dz * KEY[2]);
  const wl = Math.pow(w, 40) * 5 + Math.pow(w, 4) * 0.6;
  const kl = Math.pow(k, 24) * 3.5;
  r += wl * 1.0 + kl; g += wl * 0.8 + kl * 0.9; b += wl * 0.55 + kl * 0.75;
  return [r, g, b];
}

// ---- marching ----
// Span of a ray through the union of the scene's bounding spheres (grown by `grow`).
let SPAN_IN = 0, SPAN_OUT = 0;
function span(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, grow: number): boolean {
  let tin = 1e9, tout = -1;
  for (let i = 0; i < BOUNDS.length; i++) {
    const s = BOUNDS[i];
    const cx = ox - s[0], cy = oy - s[1], cz = oz - s[2], r = s[3] + grow;
    const b = cx * dx + cy * dy + cz * dz;
    const disc = b * b - (cx * cx + cy * cy + cz * cz - r * r);
    if (disc < 0) continue;
    const q = Math.sqrt(disc), t1 = -b + q;
    if (t1 < 0) continue;
    const t0 = -b - q;
    if (t0 < tin) tin = t0 < 0 ? 0 : t0;
    if (t1 > tout) tout = t1;
  }
  SPAN_IN = tin; SPAN_OUT = tout;
  return tout >= 0;
}

function nearScene(x: number, y: number, z: number, grow: number): boolean {
  for (let i = 0; i < BOUNDS.length; i++) {
    const s = BOUNDS[i];
    const dx = x - s[0], dy = y - s[1], dz = z - s[2], r = s[3] + grow;
    if (dx * dx + dy * dy + dz * dz < r * r) return true;
  }
  return false;
}

let HIT_MAT = 0;
function march(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tmax: number): number {
  if (!span(ox, oy, oz, dx, dy, dz, 0)) return -1;
  let t = SPAN_IN;
  if (SPAN_OUT < tmax) tmax = SPAN_OUT;
  for (let i = 0; i < 160; i++) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    const d = map(x, y, z);
    if (d < 0.0004 * t) { HIT_MAT = MAT; return t; }
    t += d * 0.85;
    if (t > tmax) break;
  }
  return -1;
}

function normalAt(x: number, y: number, z: number): [number, number, number] {
  const e = 0.0006;
  const a = map(x + e, y - e, z - e), b = map(x - e, y - e, z + e);
  const c = map(x - e, y + e, z - e), d = map(x + e, y + e, z + e);
  return norm(a - b - c + d, -a - b + c + d, -a + b - c + d);
}

function softShadow(x: number, y: number, z: number, lx: number, ly: number, lz: number, k: number, steps: number): number {
  if (!span(x, y, z, lx, ly, lz, 0.12)) return 1;
  let res = 1, t = SPAN_IN > 0.012 ? SPAN_IN : 0.012;
  const tEnd = SPAN_OUT < 2.5 ? SPAN_OUT : 2.5;
  for (let i = 0; i < steps; i++) {
    if (t > tEnd) break;
    const h = map(x + lx * t, y + ly * t, z + lz * t);
    const s = (k * h) / t;
    if (s < res) res = s;
    if (res < 0.003) return 0;
    t += h < 0.012 ? 0.012 : h > 0.2 ? 0.2 : h;
    if (t > 2.5) break;
  }
  res = res < 0 ? 0 : res;
  return res * res * (3 - 2 * res);
}

function ambientOcc(x: number, y: number, z: number, nx: number, ny: number, nz: number, floor: boolean): number {
  if (!floor && !nearScene(x, y, z, 0.3)) return 1;
  let occ = 0, w = 1;
  for (let i = 1; i <= 5; i++) {
    const h = 0.025 * i * i * 0.6 + 0.01;
    const px = x + nx * h, py = y + ny * h, pz = z + nz * h;
    let d = map(px, py, pz);
    if (floor) d = Math.min(d, py + 0.0);
    occ += (h - Math.min(d, h)) * w;
    w *= 0.7;
  }
  const a = 1 - occ * 2.2;
  return a < 0 ? 0 : a > 1 ? 1 : a;
}

// ---- shading ----
let CR = 0, CG = 0, CB = 0, CE_R = 0, CE_G = 0, CE_B = 0, CGLOW = 0, CDEPTH = 0, CMAT = 0;

function lightSurface(x: number, y: number, z: number, nx: number, ny: number, nz: number, vx: number, vy: number, vz: number,
  ar: number, ag: number, ab: number, spec: number, pw: number, metal: number, sss: number, sheen: number, isFloor: boolean): void {
  const shK = softShadow(x + nx * 0.002, y + ny * 0.002, z + nz * 0.002, KEY[0], KEY[1], KEY[2], 10, 40);
  const shR = softShadow(x + nx * 0.002, y + ny * 0.002, z + nz * 0.002, RIM[0], RIM[1], RIM[2], 8, 26);
  const ao = ambientOcc(x, y, z, nx, ny, nz, !isFloor);
  const ndv = Math.max(0, nx * vx + ny * vy + nz * vz);
  const fres = Math.pow(1 - ndv, 5);
  let dr = 0, dg = 0, db = 0, sr = 0, sg = 0, sb = 0;
  const lights: [number[], number[], number][] = [[KEY, KEYC, shK], [RIM, RIMC, shR], [FIL, FILC, 1]];
  for (const [L, C, sh] of lights) {
    const ndl = nx * L[0] + ny * L[1] + nz * L[2];
    const wrap = sss > 0 ? Math.max(0, (ndl + sss * 0.5) / (1 + sss * 0.5)) : Math.max(0, ndl);
    const sssTint = sss * Math.max(0, wrap - Math.max(0, ndl)) * 1.5;
    const lit = wrap * sh;
    dr += C[0] * lit + C[0] * sssTint * 0.9 * sh; dg += C[1] * lit + C[1] * sssTint * 0.35 * sh; db += C[2] * lit + C[2] * sssTint * 0.1 * sh;
    if (ndl > 0 && spec > 0) {
      const hx = L[0] + vx, hy = L[1] + vy, hz = L[2] + vz;
      const hl = Math.hypot(hx, hy, hz);
      const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hl);
      const s = Math.pow(ndh, pw) * spec * (pw + 8) / 25 * sh * ndl;
      sr += C[0] * s; sg += C[1] * s; sb += C[2] * s;
    }
    // Fabric / flour sheen catches grazing light.
    if (sheen > 0) {
      const sh2 = sheen * Math.pow(1 - ndv, 3) * Math.max(0, ndl + 0.3) * sh;
      dr += C[0] * sh2; dg += C[1] * sh2; db += C[2] * sh2;
    }
  }
  // Hemisphere ambient: warm ceiling bounce, brown counter bounce.
  const t = ny * 0.5 + 0.5;
  const ar0 = 0.26 + 0.2 * t, ag0 = 0.16 + 0.19 * t, ab0 = 0.09 + 0.18 * t;
  dr += ar0 * ao; dg += ag0 * ao; db += ab0 * ao;
  const kd = 1 - metal;
  let r = ar * dr * kd * (0.35 + 0.65 * ao), g = ag * dg * kd * (0.35 + 0.65 * ao), b = ab * db * kd * (0.35 + 0.65 * ao);
  // Specular tint: metals reflect their own colour.
  const tr = metal > 0 ? 1 + (ar - 1) * metal : 1, tg = metal > 0 ? 1 + (ag - 1) * metal : 1, tb = metal > 0 ? 1 + (ab - 1) * metal : 1;
  r += sr * tr; g += sg * tg; b += sb * tb;
  // Environment reflection with Fresnel.
  if (spec > 0.2) {
    const d = 2 * (nx * vx + ny * vy + nz * vz);
    const [er, eg, eb] = env(d * nx - vx, d * ny - vy, d * nz - vz);
    const f = (metal > 0 ? 0.5 * metal : 0.04) + (1 - 0.04) * fres;
    const k = f * spec * ao * (pw > 60 ? 1 : 0.5);
    r += er * k * tr; g += eg * k * tg; b += eb * k * tb;
  }
  CR = r; CG = g; CB = b;
}

function shadeRay(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): void {
  CE_R = CE_G = CE_B = 0; CGLOW = 0;
  const tPlane = dy < 0 ? -oy / dy : 1e9;
  const tWall = dz < 0 ? (WALL_Z - oz) / dz : 1e9;
  const tBack = Math.min(tPlane, tWall);
  const t = march(ox, oy, oz, dx, dy, dz, Math.min(tBack, 8));
  if (t > 0) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    const n = normalAt(x, y, z);
    const mat = HIT_MAT;
    surface(mat, x, y, z, n[0], n[1], n[2]);
    lightSurface(x, y, z, n[0], n[1], n[2], -dx, -dy, -dz, AR, AG, AB, SPEC, POW, METAL, SSS, SHEEN, false);
    CR += ER; CG += EG; CB += EB;
    CE_R = ER; CE_G = EG; CE_B = EB;
    void FLOUR;
    CDEPTH = t; CMAT = mat;
    return;
  }
  if (tPlane < tWall) {
    const x = ox + dx * tPlane, z = oz + dz * tPlane;
    counter(x, z);
    const f = FLOUR_COV;
    const ar = CT_R + (0.96 - CT_R) * f, ag = CT_G + (0.94 - CT_G) * f, ab = CT_B + (0.9 - CT_B) * f;
    lightSurface(x, 0, z, 0, 1, 0, -dx, -dy, -dz, ar, ag, ab, 0.15 * (1 - f), 30, 0, 0, f * 0.2, true);
    // Haze toward the back of the counter.
    const haze = Math.min(1, Math.max(0, (-z - 0.3) * 0.35));
    CR += (1.0 - CR) * haze * 0.3; CG += (0.75 - CG) * haze * 0.3; CB += (0.5 - CB) * haze * 0.3;
    CDEPTH = tPlane; CMAT = M.COUNTER;
    return;
  }
  const x = ox + dx * tWall, y = oy + dy * tWall;
  wall(x, y);
  CR = BG_R; CG = BG_G; CB = BG_B; CGLOW = BG_GLOW;
  CDEPTH = tWall; CMAT = 255;
}

function primary(sx: number, sy: number): void {
  const u = (sx / W) * 2 - 1, v = 1 - (sy / H) * 2;
  const dx = fw[0] + (u * rt[0] + v * up[0]) * TAN;
  const dy = fw[1] + (u * rt[1] + v * up[1]) * TAN;
  const dz = fw[2] + (u * rt[2] + v * up[2]) * TAN;
  const l = Math.hypot(dx, dy, dz);
  shadeRay(CAM[0], CAM[1], CAM[2], dx / l, dy / l, dz / l);
}

export type Frame = { col: Float32Array; emis: Float32Array; glow: Float32Array; depth: Float32Array; mat: Uint8Array };

// `deadline` (ms since epoch): edge supersampling stops there, so a slow machine still finishes in time.
export function render(deadline: number): Frame {
  const col = new Float32Array(W * H * 3), emis = new Float32Array(W * H * 3);
  const glow = new Float32Array(W * H), depth = new Float32Array(W * H), mat = new Uint8Array(W * H);
  const y0 = 0, y1 = H;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < W; x++) {
      primary(x + 0.5, y + 0.5);
      const i = y * W + x;
      col[i * 3] = CR; col[i * 3 + 1] = CG; col[i * 3 + 2] = CB;
      emis[i * 3] = CE_R; emis[i * 3 + 1] = CE_G; emis[i * 3 + 2] = CE_B;
      glow[i] = CGLOW; depth[i] = CDEPTH; mat[i] = CMAT;
    }
  }
  // Supersample pixels on silhouettes and material borders.
  const OFF = [[0.125, 0.375], [0.625, 0.125], [0.875, 0.625], [0.375, 0.875]];
  let edges = 0;
  for (let y = Math.max(1, y0); y < Math.min(H - 1, y1); y++) {
    if (Date.now() > deadline) { process.stderr.write(`supersampling stopped at row ${y}\n`); break; }
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, m = mat[i], d = depth[i];
      let edge = false;
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (mat[j] !== m || Math.abs(depth[j] - d) > d * 0.02) { edge = true; break; }
      }
      if (!edge) continue;
      edges++;
      let r = 0, g = 0, b = 0, er = 0, eg = 0, eb = 0, gl = 0;
      for (const [ox, oy] of OFF) {
        primary(x + ox, y + oy);
        r += CR; g += CG; b += CB; er += CE_R; eg += CE_G; eb += CE_B; gl += CGLOW;
      }
      col[i * 3] = r / 4; col[i * 3 + 1] = g / 4; col[i * 3 + 2] = b / 4;
      emis[i * 3] = er / 4; emis[i * 3 + 1] = eg / 4; emis[i * 3 + 2] = eb / 4;
      glow[i] = gl / 4;
    }
  }
  process.stderr.write(`edges supersampled: ${edges}\n`);
  return { col, emis, glow, depth, mat };
}
