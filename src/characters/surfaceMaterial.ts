import { Color, ShaderMaterial, UniformsLib, UniformsUtils, Vector2 } from 'three';
import type { IUniform, Texture } from 'three';
import { CAUSTICS, DETAIL, FLASH, OCCLUSION, SCATTERING, SURROUNDINGS } from '../render/shared';
import { NOT_DRAWN } from '../render/toon';
import { SURFACE_FRAGMENT, SURFACE_VERTEX } from './surfaceShader';

function surface(own: Record<string, IUniform>): ShaderMaterial {
  const material = new ShaderMaterial({
    // The stage's uniforms are shared objects, so writing their values reaches every fighter.
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.lights), ...UniformsUtils.clone(UniformsLib.fog),
      ...SURROUNDINGS, ...DETAIL, ...FLASH, ...OCCLUSION, ...SCATTERING, ...CAUSTICS, ...own,
    },
    vertexShader: SURFACE_VERTEX,
    fragmentShader: SURFACE_FRAGMENT,
    lights: true,
    fog: true,
    vertexColors: true,
  });
  material.defaultAttributeValues = NOT_DRAWN;
  return material;
}

/** For a fighter's body and weapon. `amount` is how strongly what can glow does. */
export function fighterMaterial(glowColour: number): { material: ShaderMaterial; amount: { value: number } } {
  const amount = { value: 0 };
  const material = surface({ uGlow: amount, uGlowColor: { value: new Color(glowColour) } });
  return { material, amount };
}

/** For the face patch. `cell` is the corner of the atlas cell shown. */
export function faceMaterial(atlas: Texture): { material: ShaderMaterial; cell: Vector2 } {
  const cell = new Vector2();
  const material = surface({ uGlow: { value: 0 }, uGlowColor: { value: new Color() }, uAtlas: { value: atlas }, uCell: { value: cell } });
  material.defines = { FACE: '' };
  material.transparent = true;
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  return { material, cell };
}
