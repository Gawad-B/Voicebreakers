import { Mesh, ShaderMaterial, type Color, type IUniform, type Material, type Object3D } from 'three';
import type { Cut } from '../occluders';

/** Uniforms of one world's side of the mood circle. `uRevealR` is shared by every world. */
export interface Reveal {
  uRevealR: IUniform<number>;
  uRevealSide: IUniform<number>;
  uEdgeW: IUniform<number>;
  uEdgeColor: IUniform<Color>;
}

/** The dusk world (side 1) is cut away inside the circle, a new world (side -1) outside it. */
export function createReveal(side: 1 | -1, radius: IUniform<number>, edgeWidth: IUniform<number>, edge: IUniform<Color>): Reveal {
  return { uRevealR: radius, uRevealSide: { value: side }, uEdgeW: edgeWidth, uEdgeColor: edge };
}

/**
 * A program that may drop a pixel has the chip settle depth after it has worked the colour out, and not before: at four
 * samples a pixel that costs a sixth of the whole picture, whether anything is dropped or not. So whatever the circle or
 * a camera outside the court can cut is built twice, and drawn with the cuts only while there are any.
 */
export const cuttable = (near: boolean): Record<string, number> => ({ CUT: 1, ...(near ? { CUT_NEAR: 1 } : {}) });

/** The camera's distance from the middle beyond which `nearClear` leaves something out. */
const OUTSIDE = 14;

/** What `createCuts` switches to and fro. */
const switched = new WeakSet<Material>();

/**
 * Calls `build` with the program without cuts in force, and for `both` also with the other. The material is then as it
 * was, and three.js, told of a change, looks up at the next drawing which program that takes.
 */
export function eachCut(material: Material, both: boolean, build: () => void): void {
  if (!(material instanceof ShaderMaterial) || !switched.has(material)) return build();
  const was = material.defines['CUT'];
  for (const cut of both ? [0, 1] : [0]) {
    material.defines['CUT'] = cut;
    material.needsUpdate = true;
    build();
  }
  material.defines['CUT'] = was;
}

/** Gives everything under `root` the program it needs: with the cuts while the circle is on its way, or the camera is this far out. */
export function createCuts(root: Object3D): (circle: boolean, cameraOut: number) => void {
  const found = new Set<ShaderMaterial>();
  root.traverse((o) => {
    if (o instanceof Mesh && o.material instanceof ShaderMaterial && o.material.defines['CUT'] !== undefined) found.add(o.material);
  });
  const all = [...found];
  for (const material of all) switched.add(material);
  let moving = true;
  let outside = true;
  return (circle, cameraOut) => {
    // Back in only a little farther in, or a camera on the line would change them in every frame.
    const out = cameraOut > (outside ? OUTSIDE - 1 : OUTSIDE - 0.5);
    if (circle === moving && out === outside) return;
    moving = circle;
    outside = out;
    for (let i = 0; i < all.length; i++) {
      const material = all[i]!;
      const cut = circle || (out && material.defines['CUT_NEAR'] !== undefined) ? 1 : 0;
      if (material.defines['CUT'] === cut) continue;
      material.defines['CUT'] = cut;
      material.needsUpdate = true;
    }
  };
}

/** Without `CUT` the circle is not on its way, and what it would cut is not shown at all. */
export const REVEAL_PARS = /* glsl */ `
uniform float uRevealR;
uniform float uRevealSide;
uniform float uEdgeW;
uniform vec3 uEdgeColor;
float revealEdge(float d) {
  #if CUT
    if (uEdgeW <= 0.0) return 0.0;
    if ((d - uRevealR) * uRevealSide < 0.0) discard;
    return 1.0 - smoothstep(uEdgeW * 0.55, uEdgeW, abs(d - uRevealR));
  #else
    return 0.0;
  #endif
}
`;

const onlyCut = (test: string): string => `
  #if CUT
    ${test}
  #endif
`;

/**
 * The camera stands low, so from outside the court the near stretch of wall would hide the
 * fighters' legs. GLSL, given the world position of a fragment.
 */
export function wallClear(world: string): string {
  return onlyCut(`if (length(cameraPosition.xz) > 16.8 && ${world}.y > 0.02 && distance(${world}.xz, cameraPosition.xz) < 9.0) discard;`);
}

/**
 * The same for the posts and whatever else stands about the edge of the court: from outside, what is close to the
 * camera is left out. GLSL, given the world position of a fragment.
 */
export function nearClear(world: string): string {
  return onlyCut(`if (length(cameraPosition.xz) > ${OUTSIDE.toFixed(1)} && length(${world}.xz) > 14.0 && distance(${world}.xz, cameraPosition.xz) < 9.0) discard;`);
}

/** What the mood circle, and `also`, take out of a thing: for its stand-in, so that nothing unseen shuts out light. */
export function revealCut(reveal: Reveal, also = ''): Cut {
  return { pars: `#define CUT 1\n${REVEAL_PARS}`, test: `revealEdge(length(vWorld.xz));\n${also}`, uniforms: { ...reveal } };
}
