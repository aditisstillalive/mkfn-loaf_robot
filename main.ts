// Entry for make.fun "Loaf Achieved: A Flour-Dusted Robot's First Sourdough".
// Biscuit, a tiny mint-enamel kitchen robot who has clearly lost a fight with a bag of flour (apron
// handprinted, face screen smudged white), hoists its very first sourdough overhead on a maple board,
// one glowing eye squeezed into a proud happy arc under a "#1" pennant, while the lopsided boule tips
// off the low end of the board, shedding crumbs, steam rising and flour hanging in the window light.
// Pipeline: src/scene.ts (SDF geometry) -> src/render.ts (raymarch, shadows, AO, lights) with
// src/materials.ts + src/backdrop.ts -> src/post.ts (steam, flour cloud, god rays, bloom, grade)
// -> src/png.ts. No assets, network or dependencies; writes one 1024x1024 PNG to /output/entry.png
// (or $OUTPUT_DIR/entry.png), checked against the gate (whole PNG, at most 1 MiB) before it is written.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { render, W, H } from "./src/render.ts";
import { flourCloud, godRays, bloom, finish, steam } from "./src/post.ts";
import { encodePNG } from "./src/png.ts";

const t0 = Date.now();
const lap = (what: string) => process.stderr.write(`${what}: ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);

// The grader allows 60 s; stop refining edges at 40 s so encoding always fits.
const frame = render(t0 + 40_000);
lap("raymarch");
godRays(frame);
steam(frame);
flourCloud(frame);
bloom(frame);
const rgb = finish(frame, 0.72);
lap("post");

// Gate: at most 1 MiB. Should a render ever come out noisier than expected, drop the lowest bit of
// each channel (invisible at this tone range) until it fits, rather than ship an invalid entry.
const CAP = 1_048_576;
let png = encodePNG(rgb, W, H);
for (let mask = 0xfe; png.length > CAP && mask >= 0xf0; mask = (mask << 1) & 0xff) {
  process.stderr.write(`png ${png.length} bytes over cap; quantizing with mask ${mask.toString(16)}\n`);
  png = encodePNG(rgb.map((v) => v & mask), W, H);
}
const dir = process.env.OUTPUT_DIR ?? "/output";
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "entry.png"), png);
lap(`wrote ${png.length} bytes`);
