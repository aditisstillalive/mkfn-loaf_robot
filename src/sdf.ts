// Signed-distance primitives and blends (scalar arguments, no allocations).

export function sdSphere(x: number, y: number, z: number, r: number): number {
  return Math.sqrt(x * x + y * y + z * z) - r;
}

// Ellipsoid bound (iq): good enough for sphere tracing at modest eccentricity.
export function sdEllipsoid(x: number, y: number, z: number, a: number, b: number, c: number): number {
  const k0 = Math.sqrt((x * x) / (a * a) + (y * y) / (b * b) + (z * z) / (c * c));
  const k1 = Math.sqrt((x * x) / (a * a * a * a) + (y * y) / (b * b * b * b) + (z * z) / (c * c * c * c));
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b, c);
}

// Rounded box with outer half extents (hx, hy, hz) and corner radius r.
export function sdRoundBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number): number {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  const mx = qx > 0 ? qx : 0, my = qy > 0 ? qy : 0, mz = qz > 0 ? qz : 0;
  return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

// Capsule between a and b; also writes the segment parameter to CAP_T.
export let CAP_T = 0;
export function sdCapsule(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number, r: number,
): number {
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  let h = (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz);
  h = h < 0 ? 0 : h > 1 ? 1 : h;
  CAP_T = h;
  const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

// Torus lying in the xz plane.
export function sdTorus(x: number, y: number, z: number, R: number, r: number): number {
  const q = Math.sqrt(x * x + z * z) - R;
  return Math.sqrt(q * q + y * y) - r;
}

// Vertical capped cylinder centred at the origin.
export function sdCylY(x: number, y: number, z: number, r: number, h: number): number {
  const dx = Math.sqrt(x * x + z * z) - r, dy = Math.abs(y) - h;
  const mx = dx > 0 ? dx : 0, my = dy > 0 ? dy : 0;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(mx * mx + my * my);
}

export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

export function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

// A rigid frame: rotation (row-major 3x3, world->local) plus origin.
export type Frame = { m: Float64Array; o: [number, number, number] };

export function frame(ox: number, oy: number, oz: number, yaw: number, pitch: number, roll: number): Frame {
  // local = Rz(roll)^T * Rx(pitch)^T * Ry(yaw)^T * (world - o)
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // R = Ry * Rx * Rz (local->world); we store R^T.
  const r00 = cy * cr + sy * sp * sr, r01 = -cy * sr + sy * sp * cr, r02 = sy * cp;
  const r10 = cp * sr, r11 = cp * cr, r12 = -sp;
  const r20 = -sy * cr + cy * sp * sr, r21 = sy * sr + cy * sp * cr, r22 = cy * cp;
  const m = new Float64Array([r00, r10, r20, r01, r11, r21, r02, r12, r22]);
  return { m, o: [ox, oy, oz] };
}

// Local point -> world point (uses R = transpose of stored m).
export function toWorld(f: Frame, x: number, y: number, z: number): [number, number, number] {
  const m = f.m;
  return [
    m[0] * x + m[3] * y + m[6] * z + f.o[0],
    m[1] * x + m[4] * y + m[7] * z + f.o[1],
    m[2] * x + m[5] * y + m[8] * z + f.o[2],
  ];
}
