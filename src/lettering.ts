// A tiny stroke font for the props' lettering ("#1" on the pennant, "FLOUR" on the bag).
// Each glyph is a list of segments in a unit box (x, y in -0.5..0.5); ink is a soft distance threshold.
import { smoothstep } from "./noise.ts";

type Seg = [number, number, number, number];

function poly(pts: number[][]): Seg[] {
  const out: Seg[] = [];
  for (let i = 0; i + 1 < pts.length; i++) out.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
  return out;
}

const ring: number[][] = [];
for (let k = 0; k <= 12; k++) ring.push([0.32 * Math.cos((k / 12) * Math.PI * 2), 0.5 * Math.sin((k / 12) * Math.PI * 2)]);

const GLYPH: Record<string, Seg[]> = {
  "#": [[-0.2, -0.5, -0.1, 0.5], [0.15, -0.5, 0.25, 0.5], [-0.45, 0.18, 0.5, 0.18], [-0.5, -0.18, 0.45, -0.18]],
  "1": [[0.05, -0.5, 0.05, 0.5], [0.05, 0.5, -0.28, 0.24], [-0.25, -0.5, 0.35, -0.5]],
  F: [[-0.28, -0.5, -0.28, 0.5], [-0.28, 0.5, 0.3, 0.5], [-0.28, 0.04, 0.2, 0.04]],
  L: [[-0.28, 0.5, -0.28, -0.5], [-0.28, -0.5, 0.3, -0.5]],
  O: poly(ring),
  U: [...poly([[-0.3, 0.5], [-0.3, -0.18], [-0.17, -0.44], [0, -0.5], [0.17, -0.44], [0.3, -0.18], [0.3, 0.5]])],
  R: [...poly([[-0.3, -0.5], [-0.3, 0.5], [0.12, 0.5], [0.3, 0.38], [0.3, 0.13], [0.12, 0.01], [-0.3, 0.01]]), [0.02, 0.01, 0.32, -0.5]],
};

// Ink coverage (0..1) of `text` centred at the origin, glyph height 1, advance `adv`, stroke radius `w`.
export function inkAt(u: number, v: number, text: string, adv: number, w: number): number {
  let d = 9;
  const x0 = -((text.length - 1) * adv) / 2;
  for (let c = 0; c < text.length; c++) {
    const gx = u - (x0 + c * adv);
    if (Math.abs(gx) > adv) continue;
    for (const [ax, ay, bx, by] of GLYPH[text[c]]) {
      const qx = gx - ax, qy = v - ay, sx = bx - ax, sy = by - ay;
      const t = Math.max(0, Math.min(1, (qx * sx + qy * sy) / (sx * sx + sy * sy)));
      const dd = Math.hypot(qx - sx * t, qy - sy * t);
      if (dd < d) d = dd;
    }
  }
  return smoothstep(w + 0.04, w - 0.01, d);
}
