// Entry for make.fun "Loaf Achieved: A Flour-Dusted Robot's First Sourdough".
// Biscuit, a tiny mint-enamel kitchen robot who has clearly lost a fight with a bag of flour, hoists its
// very first sourdough overhead, one glowing eye squeezed shut with pride, while the loaf slumps off
// the low end of the board. Rendered here as a 3D raymarched scene (src/), with no assets, network or
// dependencies, and written as one 1024x1024 PNG to /output/entry.png (or $OUTPUT_DIR/entry.png).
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

const png = encodePNG(rgb, W, H);
const dir = process.env.OUTPUT_DIR ?? "/output";
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "entry.png"), png);
lap(`wrote ${png.length} bytes`);
