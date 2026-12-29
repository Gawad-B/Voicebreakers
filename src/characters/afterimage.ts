/** What a fighter leaves behind when it slips away: its own shape, frozen and see-through, thinning out from the feet up. */
import { Color, Group, ShaderMaterial, Skeleton, SkinnedMesh } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { LAYER_NOT_MIRRORED } from '../render/shared';

const VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
  vNormalW = mat3( modelMatrix ) * objectNormal;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uAge;
uniform float uFloor;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  float height = ( vWorld.y - uFloor ) / 1.8;
  // Whole for more than half its time, then it tears and thins away fast, the lowest part first.
  float gone = clamp( ( uAge - 0.6 ) * 3.0 - height * 0.35, 0.0, 1.0 );
  // Two slanted waves that never line up, so no tear runs round the body like a ring.
  float tear = 0.5 + 0.25 * ( sin( vWorld.x * 17.0 + vWorld.y * 9.0 + 2.0 * sin( vWorld.z * 13.0 ) )
    + sin( vWorld.z * 23.0 - vWorld.y * 21.0 + vWorld.x * 11.0 ) );
  if ( tear < gone ) discard;
  float rim = 1.0 - abs( dot( normalize( vNormalW ), normalize( cameraPosition - vWorld ) ) );
  rim *= rim;
  float fade = 1.0 - uAge * uAge * uAge * uAge;
  float front = 1.0 - smoothstep( 0.0, 0.12, tear - gone );
  vec3 color = uColor * ( 0.62 + rim * 2.3 + front * step( 0.001, gone ) * 2.0 ) + rim * rim * 0.5;
  gl_FragColor = vec4( color, ( 0.52 + rim * 0.45 ) * fade );
  #include <colorspace_fragment>
}`;

interface Source {
  geometry: BufferGeometry;
  skeleton: Skeleton;
  mesh: SkinnedMesh;
  /** Whether it is on screen now, so belongs to the next afterimage. */
  shown(): boolean;
}

export interface Afterimage {
  root: Object3D;
  /** For so many seconds. 0 takes away what is still there. */
  leave(seconds: number, floor: number): void;
  update(dt: number): void;
  dispose(): void;
}

export function createAfterimage(sources: readonly Source[], colour: number): Afterimage {
  const age = { value: 1 };
  const floor = { value: 0 };
  const material = new ShaderMaterial({
    uniforms: { uColor: { value: new Color(colour) }, uAge: age, uFloor: floor },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
  });
  const root = new Group();
  const copies = sources.map((source) => {
    const skeleton = new Skeleton(source.skeleton.bones, source.skeleton.boneInverses);
    skeleton.computeBoneTexture();
    // Frozen: nothing moves it but `leave`.
    skeleton.update = () => {};
    const mesh = new SkinnedMesh(source.geometry, material);
    mesh.bind(skeleton, source.mesh.bindMatrix);
    mesh.frustumCulled = false;
    mesh.layers.set(LAYER_NOT_MIRRORED);
    // Drawn once with the first frame, where it shows nothing, so its program is built before the first slip.
    mesh.onAfterRender = () => { if (age.value >= 1) mesh.visible = false; };
    root.add(mesh);
    return { source, skeleton, mesh };
  });
  let lasts = 0;
  const reset = (): void => {
    age.value = 1;
    for (const copy of copies) copy.mesh.visible = false;
  };
  return {
    root,
    leave(seconds, at) {
      if (seconds <= 0) {
        // Before the first one the meshes still wait to be drawn once.
        if (age.value < 1) reset();
        return;
      }
      lasts = seconds;
      age.value = 0;
      floor.value = at;
      for (const copy of copies) {
        copy.skeleton.boneMatrices!.set(copy.source.skeleton.boneMatrices!);
        copy.skeleton.boneTexture!.needsUpdate = true;
        copy.mesh.visible = copy.source.shown();
      }
    },
    update(dt) {
      if (age.value >= 1 || lasts <= 0) return;
      age.value += dt / lasts;
      if (age.value >= 1) reset();
    },
    dispose() {
      material.dispose();
      for (const copy of copies) copy.skeleton.dispose();
      root.removeFromParent();
    },
  };
}
