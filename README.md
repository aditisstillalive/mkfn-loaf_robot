[![bounty](https://make.fun/badge/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7.svg)](https://make.fun/bounty/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7)
[![rank](https://make.fun/badge/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7/aditisstillalive/mkfn-loaf_robot/rank.svg)](https://make.fun/bounty/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7)
[![reward](https://make.fun/badge/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7/aditisstillalive/mkfn-loaf_robot/reward.svg)](https://make.fun/bounty/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7)

# Loaf Achieved: A Flour-Dusted Robot's First Sourdough

Entry for the make.fun bounty [Loaf Achieved](https://make.fun/bounty/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7).

**Biscuit's first loaf.** A tiny mint-enamel kitchen robot has clearly lost a fight with a bag of flour. Its red apron carries a floury handprint, and its face screen is smudged white. It hoists its very first sourdough overhead on a maple peel, one glowing eye squeezed into a proud squint above a beaming smile. Meanwhile the lopsided, crusty boule (raised ear, flour in its crackle, a "#1" pennant) tips off the low end of the peel, sagging heavily over the edge and shedding crumbs, with steam still rising. Flour hangs in the morning light of a warm, softly out-of-focus kitchen.

## How it is made

`main.ts` renders the picture itself as a 3D scene, then writes one 1024×1024 PNG to `/output/entry.png`. It uses no assets, no network and no dependencies.

| file | subsystem |
| --- | --- |
| `src/scene.ts` | signed-distance geometry: robot, ribbed hose arms, board, lopsided loaf with its scored ear, flour bag, bowl, with bounding spheres |
| `src/materials.ts` | enamel, apron fabric, steel, crust and crumb, wood, paper, ceramic; the flour layer; the glowing face screen |
| `src/render.ts` | camera, sphere tracing, soft shadows, ambient occlusion, a three-light rig, Fresnel reflections, edge supersampling |
| `src/backdrop.ts` | the defocused kitchen wall (window, tiles, shelf, copper pans, bokeh) and the butcher-block counter |
| `src/post.ts` | steam off the loaf, flour cloud and motes, window god rays, bloom, ACES tone map, grade and vignette |
| `src/lettering.ts` | a small stroke font for the "#1" pennant and the FLOUR bag label |
| `src/png.ts`, `src/noise.ts` | PNG encoder on `node:zlib`; value noise and fBm |

Run it locally with `OUTPUT_DIR=./out node main.ts` (Node 22.18 or later). On a 2.5 GHz laptop core it takes about 20–26 s. Edge refinement stops at a 40 s deadline, so it always finishes inside the grader's 60 s.

MIT licensed.
