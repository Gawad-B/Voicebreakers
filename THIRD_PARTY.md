# Third-party parts

| What | Version or commit | Author | Licence | Link | Used for |
|---|---|---|---|---|---|
| three.js | 0.188.0 | three.js authors | MIT | https://threejs.org/ | 3D graphics |
| @mediapipe/tasks-vision | 1.5.0 | Google (MediaPipe) | Apache-2.0 | https://www.npmjs.com/package/@mediapipe/tasks-vision | Hand reading (`public/vendor/mediapipe/`, with its LICENSE and NOTICE) |
| Hand Landmarker model | float16, version 1 | Google | Apache-2.0 | [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20(Lite_Full)%20with%20Fairness%20Oct%202021.pdf) | Hand reading (`public/vendor/models/hand_landmarker.task`) |
| vosk-browser | 0.0.8 | Ciaran O'Reilly | Apache-2.0 | https://github.com/ccoreilly/vosk-browser | Voice reading: the Vosk library and Kaldi, built for the browser |
| uuid | 9.0.0 | Robert Kieffer and other contributors | MIT | https://github.com/uuidjs/uuid | Inside vosk-browser |
| OpenFst | 1.8.0 | The OpenFst authors | Apache-2.0 | https://www.openfst.org/ | Inside vosk-browser |
| libarchive | 3.5.1 | Tim Kientzle and other contributors | BSD-2-Clause | https://www.libarchive.org/ | Inside vosk-browser: unpacks the voice model |
| zlib | 1.2.12 | Jean-loup Gailly and Mark Adler | Zlib | https://zlib.net/ | Inside vosk-browser: unpacks the voice model |
| CLAPACK | 3.2.1 | The LAPACK authors (University of Tennessee and others) | BSD-3-Clause, LAPACK's licence; CLAPACK's own page names none | https://www.netlib.org/clapack/ | Inside vosk-browser: mathematics |
| Vosk small Japanese model | 0.22 | Alpha Cephei | Apache-2.0 | https://alphacephei.com/vosk/models | Voice reading (`public/vendor/models/vosk-ja.json` and `vosk-ja.part0` onwards, repacked from the zip and cut into parts) |
| Paving Stones 125 A, Marble 016, Metal 048 C | 1K-JPG | Lennart Demes (ambientCG) | CC0-1.0 | [stone](https://ambientcg.com/view?id=PavingStones125A), [marble](https://ambientcg.com/view?id=Marble016), [metal](https://ambientcg.com/view?id=Metal048C) | Stone, marble and brass of the arena (`public/textures/`, saved again as five files: `stone-relief.jpg` joins the normal map and the height, `rough.jpg` the three roughness maps) |
| 37 hits/punches | as downloaded 2026-12-26 | Independent.nu | CC0-1.0 | https://opengameart.org/content/37-hitspunches | Layers of the sound effects (`public/sounds/`, made by `scripts/make-sounds.py`) |
| 75 CC0 breaking / falling / hit sfx, 100 CC0 metal and wood SFX, 80 CC0 RPG SFX | as downloaded 2026-12-26 | rubberduck | CC0-1.0 | [breaking](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), [metal and wood](https://opengameart.org/content/100-cc0-metal-and-wood-sfx), [RPG](https://opengameart.org/content/80-cc0-rpg-sfx) | Layers of the sound effects |
| Universal Animation Library Standard | glTF export at commit `e24c23cf2a1323488a3faa226ea7ea21f644b73e` | Quaternius (repository by J-Ponzo) | CC0-1.0 | [author](https://quaternius.com/packs/universalanimationlibrary.html), [export](https://github.com/J-Ponzo/gltf-universal-animation-library) | Fighter movement (`public/vendor/motion/`) |
| Dela Gothic One (`@fontsource/dela-gothic-one`) | 5.3.1 | The Dela Gothic Project Authors | OFL-1.1 | https://fontsource.org/fonts/dela-gothic-one | Lettering on screen |
| Barlow Condensed (`@fontsource/barlow-condensed`) | 5.3.1 | The Barlow Project Authors | OFL-1.1 | https://fontsource.org/fonts/barlow-condensed | Lettering on screen |
| Vite | 8.4.6 | VoidZero Inc. and Vite contributors | MIT | https://vite.dev | Build and local server (development tool) |
| TypeScript | 7.1.2 | Microsoft | Apache-2.0 | https://www.typescriptlang.org/ | Type checking (development tool) |
| Vitest | 5.1.2 | VoidZero Inc. and Vitest contributors | MIT | https://vitest.dev | Tests (development tool) |
| playwright-core | 1.66.1 | Microsoft | Apache-2.0 | https://playwright.dev | Browser tests (development tool) |
| @types/three | 0.188.0 | DefinitelyTyped contributors | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/three | Types for three.js (development tool) |

The characters, arena, moves, sounds and pictures in the game are original to this project. The sound effects are mixed ahead of time by `scripts/make-sounds.py`, which lays the recordings named above over bass, cracks and ringing made by code.

The hand photos used by the browser tests are MediaPipe's sample pictures, downloaded by `tests/helpers/fake-feeds.mjs` when the tests run; they are not part of the game.
