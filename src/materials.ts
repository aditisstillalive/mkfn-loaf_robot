// Surface materials: albedo, gloss, metalness, subsurface warmth, emission, and the flour layer.
// The face screen draws Biscuit's expression: one big glowing eye squeezed into a proud happy arc,
// cheek glow, a tiny smile, and a flour smudge across the glass.
import { M, headLocal, boardLocalPt, loafLocal, LOAF_GROOVE, BAG, FLAG_TOP } from "./scene.ts";
import { fbm3, noise3, smoothstep } from "./noise.ts";
import { inkAt } from "./lettering.ts";

export let AR = 0, AG = 0, AB = 0;     // albedo
export let SPEC = 0, POW = 1, METAL = 0, SSS = 0, SHEEN = 0;
export let ER = 0, EG = 0, EB = 0;     // emission
export let FLOUR = 0;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function set(r: number, g: number, b: number, spec: number, pow: number, metal = 0, sss = 0) {
  AR = r; AG = g; AB = b; SPEC = spec; POW = pow; METAL = metal; SSS = sss; SHEEN = 0;
}

// Generic dusting: thicker on upward-facing surfaces, broken up by noise.
function dust(x: number, y: number, z: number, ny: number, amount: number, scale: number): number {
  const n = fbm3(x * scale, y * scale, z * scale, 4);
  const v = n + ny * 0.13 + (amount - 0.5) * 0.22;
  // Powdery edge: a wide ramp broken by fine speckle, so it reads as dust rather than paint.
  const speck = noise3(x * 95, y * 95, z * 95);
  return smoothstep(0.5, 0.68, v + (speck - 0.5) * 0.12) * Math.min(1, amount + 0.25) * (0.8 + 0.2 * speck);
}

function applyFlour(f: number) {
  FLOUR = f;
  if (f <= 0) return;
  AR = mix(AR, 0.97, f); AG = mix(AG, 0.95, f); AB = mix(AB, 0.91, f);
  SPEC *= 1 - f * 0.9; METAL *= 1 - f; SSS = mix(SSS, 0.25, f); SHEEN = mix(SHEEN, 0.15, f);
}

// "#1" lettered on the pennant, near the pole where it is widest.
function flagText(px: number, py: number): number {
  const h = 0.056, cx = -0.083;
  return inkAt((px - cx) / h, py / h, "#1", 0.75, 0.09);
}

// Biscuit's face, in screen-local coords (u right, v up, ~ +-0.21 x +-0.14).
function face(u: number, v: number): void {
  // The eye: a thick glowing arch, squeezed shut with pride.
  // Only the top of the arc is drawn (a squint), so it never closes into a ring with the smile.
  const cx = 0.0, cy = 0.005, R = 0.06, LEG = 0.026;
  const ex = Math.sqrt(R * R - LEG * LEG);
  let de: number;
  if (v >= cy + LEG && Math.abs(u - cx) <= ex * (v - cy) / LEG) de = Math.abs(Math.hypot(u - cx, v - cy) - R);
  else de = Math.min(Math.hypot(u - (cx - ex), v - cy - LEG), Math.hypot(u - (cx + ex), v - cy - LEG));
  const core = smoothstep(0.019, 0.012, de);
  const halo = Math.exp(-(de * de) / 0.0004);
  let r = 0.32 * core * 3.6 + 0.25 * halo * 0.6;
  let g = 0.95 * core * 3.6 + 0.9 * halo * 0.6;
  let b = 1.0 * core * 3.6 + 1.0 * halo * 0.6;
  // Inner hot line of the arch.
  const hot = smoothstep(0.005, 0.0, de) * (v >= cy ? 1 : 0.4);
  r += hot * 2.5; g += hot * 2.5; b += hot * 2.2;
  // Pride sparkle up and off to the side of the eye, clear of the arch.
  const sx = u - 0.125, sy = v - 0.075;
  const star = Math.max(0, 1 - Math.abs(sx) * 80) * Math.max(0, 1 - Math.abs(sy) * 24) +
    Math.max(0, 1 - Math.abs(sy) * 80) * Math.max(0, 1 - Math.abs(sx) * 24);
  r += star * 4.5; g += star * 4.2; b += star * 3;
  // Rosy cheek glow, pushed up by the smile.
  const ch = Math.exp(-(((Math.abs(u) - 0.135) ** 2) / 0.0012 + ((v + 0.075) ** 2) / 0.0005));
  r += ch * 1.7; g += ch * 0.45; b += ch * 0.7;
  // A big, beaming smile.
  const my = -0.062, mr = 0.058;
  let dm = 1;
  if (v <= my) dm = Math.abs(Math.hypot(u, v - my) - mr);
  else dm = Math.min(Math.hypot(u - mr, v - my), Math.hypot(u + mr, v - my));
  const mouth = smoothstep(0.013, 0.007, dm);
  r += mouth * 0.32 * 4.2; g += mouth * 0.95 * 4.2; b += mouth * 4.2;
  // Faint scanlines.
  const scan = 0.85 + 0.15 * Math.cos(v * 900);
  ER = r * scan; EG = g * scan; EB = b * scan;
}

export function surface(mat: number, x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
  ER = EG = EB = 0; FLOUR = 0;
  switch (mat) {
    case M.ENAMEL: {
      set(0.26, 0.6, 0.5, 0.55, 90, 0, 0.05);
      const chip = smoothstep(0.78, 0.82, noise3(x * 25, y * 25, z * 25)) * 0.25;
      AR -= chip * 0.2; AG -= chip * 0.3; AB -= chip * 0.3;
      applyFlour(dust(x, y, z, ny, y > 0.72 ? 0.78 : 0.5, 7));
      break;
    }
    case M.APRON: {
      set(0.62, 0.07, 0.07, 0.05, 8, 0, 0.15);
      SHEEN = 0.35;
      // Pocket stitching and hem.
      const pocket = Math.max(Math.abs(x - 0.0) - 0.1, Math.abs(y - 0.3) - 0.055);
      const stitch = smoothstep(0.004, 0.0, Math.abs(pocket)) * (Math.cos((x + y) * 400) > 0 ? 1 : 0);
      AR = mix(AR, 0.95, stitch * 0.7); AG = mix(AG, 0.85, stitch * 0.7); AB = mix(AB, 0.75, stitch * 0.7);
      let f = dust(x, y, z, ny, 0.6, 9);
      // A flour handprint smacked on the bib.
      const hx = x + 0.06, hy = y - 0.47;
      let pr = Math.hypot(hx, hy) - 0.035;
      for (let k = -1; k <= 1; k++) pr = Math.min(pr, Math.hypot((hx - k * 0.026) * 1.5, hy - 0.05) - 0.019);
      f = Math.max(f, smoothstep(0.004, -0.003, pr) * (0.75 + 0.25 * noise3(x * 80, y * 80, z * 80)));
      applyFlour(f);
      break;
    }
    case M.STEEL: {
      set(0.62, 0.6, 0.58, 0.9, 140, 0.85);
      applyFlour(dust(x, y, z, ny, 0.6, 12));
      break;
    }
    case M.BEZEL: set(0.8, 0.72, 0.6, 1.0, 200, 0.9); applyFlour(dust(x, y, z, ny, 0.5, 14)); break;
    case M.RUBBER: set(0.1, 0.085, 0.08, 0.2, 20); applyFlour(dust(x, y, z, ny, 0.7, 10)); break;
    case M.RED: set(0.75, 0.12, 0.1, 0.7, 110); applyFlour(dust(x, y, z, ny, 0.5, 11)); break;
    case M.BULB: set(1, 0.6, 0.3, 1, 200); ER = 6; EG = 3.2; EB = 1.2; break;
    case M.GLASS: {
      set(0.015, 0.025, 0.04, 0.45, 300, 0);
      const [u, v] = headLocal(x, y, z);
      face(u, v + 0.005);
      // Flour smudge wiped across the lower-left corner of the glass, clear of the eye.
      const corner = smoothstep(-0.12, -0.26, u + v * 0.9);
      const sm = smoothstep(0.5, 0.6, fbm3(x * 10, y * 10, z * 10, 4) * 0.6 + corner * 0.55);
      if (sm > 0) {
        ER *= 1 - sm * 0.85; EG *= 1 - sm * 0.85; EB *= 1 - sm * 0.85;
        applyFlour(sm * 0.9);
      }
      break;
    }
    case M.BREAD: {
      const [lx, ly, lz] = boardLocalPt(x, y, z);
      loafLocal(lx, ly, lz);
      const groove = LOAF_GROOVE;
      // Crust: deep caramel on top, golden on the flanks, darker where it sagged.
      const top = smoothstep(0.0, 0.8, ny);
      // Matte golden-tan flanks deepening to a dark caramel crown.
      set(mix(0.4, 0.15, top), mix(0.18, 0.055, top), mix(0.045, 0.014, top), 0.05, 10, 0, 0.12);
      // Crackled crust: dark fissures in a cellular-looking pattern.
      const crack = smoothstep(0.018, 0.0, Math.abs(noise3(lx * 40, ly * 40, lz * 40) - 0.5)) * smoothstep(0.3, 0.8, ny);
      AR *= 1 - crack * 0.3; AG *= 1 - crack * 0.35; AB *= 1 - crack * 0.35;
      // Tiny crust blisters: fine and faint, so they read as texture rather than spots.
      const blister = smoothstep(0.78, 0.86, noise3(lx * 110, ly * 110, lz * 110));
      AR *= 1 - blister * 0.15; AG *= 1 - blister * 0.2; AB *= 1 - blister * 0.2;
      const mott = 0.85 + 0.3 * fbm3(lx * 14, ly * 14, lz * 14, 3);
      AR *= mott; AG *= mott; AB *= mott;
      // The opened ear of the score: pale, crumb-coloured.
      const ear = smoothstep(0.006, -0.002, groove);
      AR = mix(AR, 0.8, ear); AG = mix(AG, 0.52, ear); AB = mix(AB, 0.22, ear);
      // Fine flour settled in the crevices: the crackle fissures, the lip of the score, and a
      // light sifted speckle on the crown, rather than blotches.
      const lip = smoothstep(0.03, 0.008, groove) * (1 - ear);
      const sift = smoothstep(0.55, 0.8, noise3(lx * 90, ly * 90, lz * 90)) * smoothstep(0.2, 0.9, ny);
      const f = Math.min(0.85, crack * 0.8 + lip * 0.3 + sift * 0.55) * (1 - ear);
      applyFlour(f);
      SSS = 0.1;
      break;
    }
    case M.BOARD: {
      const [lx, ly, lz] = boardLocalPt(x, y, z);
      const grain = 0.5 + 0.5 * Math.sin(lz * 120 + fbm3(lx * 3, ly * 3, lz * 9, 3) * 14);
      set(0.78 - grain * 0.12, 0.52 - grain * 0.1, 0.27 - grain * 0.06, 0.25, 40);
      applyFlour(dust(x, y, z, ny, 0.7, 10));
      break;
    }
    case M.FLAG: {
      set(0.72, 0.06, 0.05, 0.1, 20, 0, 0.3);
      const [lx, ly] = boardLocalPt(x, y, z);
      const ink = flagText(lx - FLAG_TOP[0], ly - FLAG_TOP[1] + 0.06);
      AR = mix(AR, 0.95, ink); AG = mix(AG, 0.9, ink); AB = mix(AB, 0.8, ink);
      break;
    }
    case M.CRUMB: set(0.42, 0.18, 0.05, 0.05, 10, 0, 0.4); applyFlour(dust(x, y, z, ny, 0.3, 40)); break;
    case M.FLOUR: set(0.97, 0.95, 0.91, 0.04, 6, 0, 0.35); FLOUR = 1; break;
    case M.PAPER: {
      set(0.7, 0.52, 0.32, 0.06, 10);
      const m = BAG.m, o = BAG.o;
      const px = x - o[0], py = y - o[1], pz = z - o[2];
      const lx = m[0] * px + m[1] * py + m[2] * pz;
      const ly = m[3] * px + m[4] * py + m[5] * pz;
      const lz = m[6] * px + m[7] * py + m[8] * pz;
      // Red label on the side facing us, lettered FLOUR (reads left to right along -ly).
      const face = smoothstep(0.05, 0.075, lz);
      const label = face * smoothstep(0.008, 0.0, Math.max(Math.abs(ly - 0.075) - 0.11, Math.abs(lx) - 0.05));
      AR = mix(AR, 0.72, label); AG = mix(AG, 0.1, label); AB = mix(AB, 0.08, label);
      const ink = label * inkAt(-(ly - 0.075) / 0.042, lx / 0.042, "FLOUR", 0.9, 0.1);
      AR = mix(AR, 0.97, ink); AG = mix(AG, 0.93, ink); AB = mix(AB, 0.85, ink);
      applyFlour(dust(x, y, z, ny, 0.3, 9) * (1 - label * 0.7));
      break;
    }
    case M.CERAMIC: {
      set(0.9, 0.82, 0.68, 0.6, 120);
      const stripe = smoothstep(0.01, 0.0, Math.abs(y - 0.15) - 0.012);
      AR = mix(AR, 0.2, stripe); AG = mix(AG, 0.38, stripe); AB = mix(AB, 0.6, stripe);
      applyFlour(dust(x, y, z, ny, 0.5, 10));
      break;
    }
    default: set(0.5, 0.5, 0.5, 0.1, 10);
  }
}
