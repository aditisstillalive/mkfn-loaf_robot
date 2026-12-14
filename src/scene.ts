// Scene geometry: the flour-dusted kitchen robot (Biscuit), its board, the lopsided sourdough,
// and the counter props. One signed-distance function `map` with bounding-sphere culling per group;
// the hit material lands in `MAT`. World units: the robot is about 1.0 tall; y is up, +z faces camera.
import { sdSphere, sdEllipsoid, sdRoundBox, sdCapsule, sdTorus, sdCylY, smin, smax, frame, toWorld, CAP_T } from "./sdf.ts";
import { noise3 } from "./noise.ts";

export const M = {
  NONE: 0, ENAMEL: 1, APRON: 2, STEEL: 3, GLASS: 4, RUBBER: 5, BREAD: 6, BOARD: 7,
  COUNTER: 8, FLOUR: 9, PAPER: 10, CERAMIC: 11, BULB: 12, RED: 13, BEZEL: 14, FLAG: 15, CRUMB: 16,
} as const;

export let MAT = 0;

// ---- poses ----
// Head tipped back and to one side: chin up, proud.
export const HEAD = frame(0.0, 0.87, 0.03, 0.1, -0.2, 0.18);
// Board hoisted overhead, dipping toward screen-right where the loaf is sliding off.
export const BOARD = frame(-0.06, 1.2, 0.14, 0.0, 0.1, -0.13);

const SH_L: [number, number, number] = [-0.25, 0.53, 0.02];
const SH_R: [number, number, number] = [0.25, 0.53, 0.02];
const HAND_L = toWorld(BOARD, -0.33, -0.075, 0.0);
const HAND_R = toWorld(BOARD, 0.33, -0.075, 0.0);
const elbow = (s: number[], h: number[], side: number): [number, number, number] =>
  [(s[0] + h[0]) / 2 + side * 0.13, (s[1] + h[1]) / 2 - 0.03, (s[2] + h[2]) / 2 + 0.06];
const EL_L = elbow(SH_L, HAND_L, -1);
const EL_R = elbow(SH_R, HAND_R, 1);

// Crumbs and flour flakes falling from the drooping end of the loaf.
export const CRUMBS: [number, number, number, number][] = [
  [...toWorld(BOARD, 0.47, -0.08, 0.05), 0.016],
  [...toWorld(BOARD, 0.52, -0.25, -0.01), 0.013],
  [...toWorld(BOARD, 0.46, -0.42, 0.06), 0.011],
  [...toWorld(BOARD, 0.55, -0.58, 0.02), 0.009],
] as [number, number, number, number][];

// Bounding spheres of every group in `map` (cx, cy, cz, r): the renderer skips rays that miss them all.
export const BOUNDS: number[][] = [
  [0, 0.38, 0.02, 0.42],
  [HEAD.o[0], HEAD.o[1] + 0.06, HEAD.o[2], 0.52],
  [-0.33, 0.85, 0.08, 0.42],
  [0.33, 0.85, 0.08, 0.42],
  [BOARD.o[0] + 0.05, BOARD.o[1] + 0.02, BOARD.o[2], 0.76],
  [-0.55, 0.1, -0.25, 0.45],
  [0.72, 0.2, -0.42, 0.33],
];

// ---- bounding helpers ----
function bound(x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number): number {
  const dx = x - cx, dy = y - cy, dz = z - cz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

// Ribbed hose arm (shoulder -> elbow -> hand).
function arm(x: number, y: number, z: number, s: number[], e: number[], h: number[]): number {
  let d1 = sdCapsule(x, y, z, s[0], s[1], s[2], e[0], e[1], e[2], 0.038);
  const t1 = CAP_T;
  d1 -= 0.006 * Math.cos(t1 * 40);
  let d2 = sdCapsule(x, y, z, e[0], e[1], e[2], h[0], h[1], h[2], 0.036);
  const t2 = CAP_T;
  d2 -= 0.006 * Math.cos(t2 * 40);
  return Math.min(d1, d2);
}

// ---- loaf in board-local coordinates ----
export let LOAF_GROOVE = 1;
const LEAN = 0.32, LEAN_C = Math.cos(LEAN), LEAN_S = Math.sin(LEAN);
export function loafLocal(x: number, y: number, z: number): number {
  // A tall boule that rose crooked: it leans like a tower toward the low end of the board.
  // A round boule tipped over toward the low end: rotate about a pivot on the board.
  const qx = x - 0.3, qy = y - 0.02;
  const sx = LEAN_C * qx - LEAN_S * qy + 0.13, dy = LEAN_S * qx + LEAN_C * qy - 0.17;
  const dome = sdEllipsoid(sx, dy, z, 0.225, 0.19, 0.2);
  // Lopsided: the leaning shoulder ballooned higher than the other...
  const bulge = sdEllipsoid(sx - 0.1, dy - 0.07, z, 0.16, 0.15, 0.175);
  // ...and the whole overhang sags heavily down over the board's edge in one broad belly.
  const slump = sdEllipsoid(x - 0.43, y + 0.005, z, 0.15, 0.13, 0.19);
  let d = smin(smin(dome, bulge, 0.06), slump, 0.12);
  // Flat bottom where it sits on the board, rolling gently over the edge.
  d = smax(d, 0.026 - y - Math.max(0, x - 0.4) * 0.9, 0.03);
  // Baker's score: a curved cut across the camera-facing side of the dome, its upper lip
  // lifted into an "ear". The cut is the dome's section by a tilted plane, kept shallow.
  const ex = sx / 0.225, ey = dy / 0.19, ez = z / 0.2;
  const plane = -ex * 0.25 - ey * 0.6 + ez * 0.75 - 0.18;
  const near = smoothstep01((0.04 - dome) / 0.04);
  // The cut runs only part-way around, so it reads as a single curved ear, not a seam.
  const cut = Math.max(Math.abs(plane) * 0.17 - 0.007, -(dome + 0.028), (Math.abs(ex + 0.05) - 0.62) * 0.2);
  LOAF_GROOVE = cut;
  // Raised, slightly ragged ear along the upper lip of the cut.
  const rag = 0.75 + 0.5 * noise3(x * 30, y * 30, z * 30);
  d -= 0.02 * rag * near * Math.exp(-((plane + 0.065) ** 2) / 0.0018);
  d = smax(d, -cut, 0.008);
  if (d < 0.04) d += 0.007 * (noise3(x * 22, y * 22, z * 22) - 0.5);
  return d;
}

function smoothstep01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

// Toothpick pennant stuck in the dome, proclaiming "#1". Pole base, top, and pennant tip (board-local).
export const FLAG_BASE = [0.15, 0.33, -0.03], FLAG_TOP = [0.1, 0.49, -0.02];
export function flagLocal(x: number, y: number, z: number): number {
  const pole = sdCapsule(x, y, z, FLAG_BASE[0], FLAG_BASE[1], FLAG_BASE[2], FLAG_TOP[0], FLAG_TOP[1], FLAG_TOP[2], 0.006);
  // Pennant: a triangle in the pole's plane flying toward -x, with a gentle wave.
  const px = x - FLAG_TOP[0], py = y - FLAG_TOP[1] + 0.06;
  const wz = z - FLAG_TOP[2] - 0.012 * Math.sin(px * 28);
  // Triangle with vertices (0, 0.06), (0, -0.06), (-0.22, 0).
  const t = Math.max(px, Math.abs(py) - (0.06 + px * 0.273));
  const tri = Math.max(t, Math.abs(wz) - 0.003) - 0.003;
  MAT_FLAG = tri < pole ? 1 : 0;
  return Math.min(pole, tri);
}
export let MAT_FLAG = 0;

function boardLocal(x: number, y: number, z: number): number {
  // One clean peel: a single slab with a thin dowel handle.
  const slab = sdRoundBox(x, y, z, 0.44, 0.025, 0.17, 0.016);
  const dowel = sdCapsule(x, y, z, -0.42, 0.0, 0.0, -0.6, 0.0, 0.0, 0.016);
  return Math.min(slab, dowel);
}

// ---- robot body ----
function robotCore(x: number, y: number, z: number, best: number): number {
  let d = best;
  // Feet and legs.
  const ax = Math.abs(x);
  const foot = sdRoundBox(ax - 0.11, y - 0.035, z - 0.04, 0.075, 0.035, 0.095, 0.03);
  if (foot < d) { d = foot; MAT = M.RUBBER; }
  const leg = sdCapsule(ax, y, z, 0.1, 0.06, 0.0, 0.1, 0.24, 0.0, 0.042);
  if (leg < d) { d = leg; MAT = M.STEEL; }
  // Egg-shaped enamel body.
  const body = sdEllipsoid(x, y - 0.4, z, 0.245, 0.225, 0.205);
  if (body < d) { d = body; MAT = M.ENAMEL; }
  // Apron: a thin shell over the front, narrow bib above the waist, wide skirt below.
  let ap = Math.abs(sdEllipsoid(x, y - 0.4, z, 0.256, 0.236, 0.216)) - 0.006;
  ap = Math.max(ap, 0.02 - z);
  ap = Math.max(ap, y - 0.6, 0.15 - y);
  // Bib narrows smoothly into the skirt (no step at the waist).
  const wb = smoothstep01((0.52 - y) / 0.16);
  const w = 0.13 + (0.6 - y) * 0.25 + (0.27 - 0.13 - (0.6 - y) * 0.25) * wb;
  ap = Math.max(ap, ax - w);
  if (ap < d) { d = ap; MAT = M.APRON; }
  // Apron neck strap.
  const strap = sdTorus(x, (y - 0.64) * 1.0 + z * 0.35, z - 0.0, 0.085, 0.012);
  if (strap < d) { d = strap; MAT = M.APRON; }
  // Neck: accordion collar.
  const neck = sdCylY(x, y - 0.67, z, 0.065 + 0.006 * Math.cos(y * 220), 0.05);
  if (neck < d) { d = neck; MAT = M.STEEL; }
  // Shoulder balls.
  const sh = sdSphere(ax - 0.25, y - 0.53, z - 0.02, 0.06);
  if (sh < d) { d = sh; MAT = M.ENAMEL; }
  return d;
}

function robotHead(wx: number, wy: number, wz: number, best: number): number {
  const m = HEAD.m, o = HEAD.o;
  const px = wx - o[0], py = wy - o[1], pz = wz - o[2];
  const x = m[0] * px + m[1] * py + m[2] * pz;
  const y = m[3] * px + m[4] * py + m[5] * pz;
  const z = m[6] * px + m[7] * py + m[8] * pz;
  let d = best;
  const shell = sdRoundBox(x, y, z, 0.29, 0.21, 0.21, 0.1);
  if (shell < d) { d = shell; MAT = M.ENAMEL; }
  const bezel = sdRoundBox(x, y + 0.005, z - 0.2, 0.235, 0.165, 0.025, 0.05);
  if (bezel < d) { d = bezel; MAT = M.BEZEL; }
  const screen = sdRoundBox(x, y + 0.005, z - 0.212, 0.215, 0.145, 0.025, 0.042);
  if (screen < d) { d = screen; MAT = M.GLASS; }
  const ax = Math.abs(x);
  const ear = sdCylY(y, ax - 0.29, z, 0.075, 0.025) - 0.008;
  if (ear < d) { d = ear; MAT = M.RED; }
  const knob = sdSphere(ax - 0.33, y, z, 0.03);
  if (knob < d) { d = knob; MAT = M.STEEL; }
  // Antenna, angled out to the side and forward, clear of the board overhead.
  const ant = Math.min(sdCapsule(x, y, z, -0.08, 0.27, 0.04, -0.11, 0.32, 0.11, 0.011),
    sdCapsule(x, y, z, -0.11, 0.32, 0.11, -0.13, 0.33, 0.19, 0.011));
  if (ant < d) { d = ant; MAT = M.STEEL; }
  const bulb = sdSphere(x + 0.135, y - 0.335, z - 0.21, 0.03);
  if (bulb < d) { d = bulb; MAT = M.BULB; }
  return d;
}

function boardGroup(wx: number, wy: number, wz: number, best: number): number {
  const m = BOARD.m, o = BOARD.o;
  const px = wx - o[0], py = wy - o[1], pz = wz - o[2];
  const x = m[0] * px + m[1] * py + m[2] * pz;
  const y = m[3] * px + m[4] * py + m[5] * pz;
  const z = m[6] * px + m[7] * py + m[8] * pz;
  let d = best;
  const b = boardLocal(x, y, z);
  if (b < d) { d = b; MAT = M.BOARD; }
  const l = loafLocal(x, y, z);
  if (l < d) { d = l; MAT = M.BREAD; }
  const f = flagLocal(x, y, z);
  if (f < d) { d = f; MAT = MAT_FLAG ? M.FLAG : M.BOARD; }
  return d;
}

// Counter props: tipped-over flour bag with its spill, mixing bowl with whisk.
export const BAG = frame(-0.66, 0.095, -0.32, 0.55, 0, Math.PI / 2 - 0.12);
function props(x: number, y: number, z: number, best: number): number {
  let d = best;
  if (bound(x, y, z, -0.55, 0.1, -0.25, 0.45) < d) {
    const m = BAG.m, o = BAG.o;
    const px = x - o[0], py = y - o[1], pz = z - o[2];
    const lx = m[0] * px + m[1] * py + m[2] * pz;
    const ly = m[3] * px + m[4] * py + m[5] * pz;
    const lz = m[6] * px + m[7] * py + m[8] * pz;
    // Paper bag lying on its side, open end toward the robot, crumpled lip.
    let bag = sdRoundBox(lx, ly, lz, 0.1, 0.17, 0.085, 0.03);
    bag += 0.006 * Math.sin(ly * 40 + lx * 20);
    bag = Math.max(bag, -sdRoundBox(lx, ly + 0.2, lz, 0.085, 0.09, 0.07, 0.02));
    if (bag < d) { d = bag; MAT = M.PAPER; }
    // Flour pouring out in a soft mound across the counter.
    // Kept low and pushed back so the bag's FLOUR label stays fully readable.
    let fl = sdEllipsoid(x + 0.38, y, z + 0.3, 0.17, 0.03, 0.12);
    fl = smin(fl, sdEllipsoid(x + 0.2, y, z + 0.16, 0.14, 0.02, 0.1), 0.05);
    if (fl < 0.03) fl += 0.006 * (noise3(x * 30, y * 30, z * 30) - 0.5);
    if (fl < d) { d = fl; MAT = M.FLOUR; }
  }
  if (bound(x, y, z, 0.72, 0.2, -0.42, 0.33) < d) {
    // Mixing bowl.
    const bx = x - 0.72, by = y - 0.21, bz = z + 0.42;
    let bowl = Math.abs(sdSphere(bx, by, bz, 0.19)) - 0.012;
    bowl = Math.max(bowl, by, 0.018 - y);
    bowl = Math.min(bowl, sdTorus(bx, by, bz, 0.19, 0.016));
    if (bowl < d) { d = bowl; MAT = M.CERAMIC; }
    const whisk = sdCapsule(x, y, z, 0.66, 0.1, -0.4, 0.5, 0.36, -0.3, 0.014);
    if (whisk < d) { d = whisk; MAT = M.STEEL; }
    const wires = Math.abs(sdEllipsoid(x - 0.69, y - 0.07, z + 0.41, 0.05, 0.08, 0.05)) - 0.004;
    if (wires < d) { d = wires; MAT = M.STEEL; }
  }
  return d;
}

// The full scene, excluding the counter plane and wall (handled analytically).
export function map(x: number, y: number, z: number): number {
  let d = 1e9;
  MAT = M.NONE;
  if (bound(x, y, z, 0, 0.38, 0.02, 0.42) < d) d = robotCore(x, y, z, d);
  if (bound(x, y, z, HEAD.o[0], HEAD.o[1] + 0.06, HEAD.o[2], 0.52) < d) d = robotHead(x, y, z, d);
  const ba = bound(x, y, z, -0.33, 0.85, 0.08, 0.42);
  if (ba < d) { const a = arm(x, y, z, SH_L, EL_L, HAND_L); if (a < d) { d = a; MAT = M.STEEL; } }
  const bb = bound(x, y, z, 0.33, 0.85, 0.08, 0.42);
  if (bb < d) { const a = arm(x, y, z, SH_R, EL_R, HAND_R); if (a < d) { d = a; MAT = M.STEEL; } }
  // Mitten hands gripping the board.
  const hl = sdSphere(x - HAND_L[0], y - HAND_L[1], z - HAND_L[2], 0.058);
  if (hl < d) { d = hl; MAT = M.ENAMEL; }
  const hr = sdSphere(x - HAND_R[0], y - HAND_R[1], z - HAND_R[2], 0.058);
  if (hr < d) { d = hr; MAT = M.ENAMEL; }
  if (bound(x, y, z, BOARD.o[0] + 0.05, BOARD.o[1] + 0.02, BOARD.o[2], 0.76) < d) d = boardGroup(x, y, z, d);
  for (let i = 0; i < CRUMBS.length; i++) {
    const c = CRUMBS[i];
    let s = sdSphere(x - c[0], y - c[1], z - c[2], c[3]);
    if (s < 0.02) s += c[3] * 0.5 * (noise3(x * 140, y * 140, z * 140) - 0.5);
    if (s < d) { d = s; MAT = M.CRUMB; }
  }
  d = props(x, y, z, d);
  return d;
}

// Head-local coordinates of a world point (for face shading).
export function headLocal(x: number, y: number, z: number): [number, number, number] {
  const m = HEAD.m, o = HEAD.o;
  const px = x - o[0], py = y - o[1], pz = z - o[2];
  return [m[0] * px + m[1] * py + m[2] * pz, m[3] * px + m[4] * py + m[5] * pz, m[6] * px + m[7] * py + m[8] * pz];
}

export function boardLocalPt(x: number, y: number, z: number): [number, number, number] {
  const m = BOARD.m, o = BOARD.o;
  const px = x - o[0], py = y - o[1], pz = z - o[2];
  return [m[0] * px + m[1] * py + m[2] * pz, m[3] * px + m[4] * py + m[5] * pz, m[6] * px + m[7] * py + m[8] * pz];
}
