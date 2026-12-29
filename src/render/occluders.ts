/**
 * Plain stand-ins of the things that shut out light, drawn by the pass that looks for creases and by nothing else.
 * Each holds only the normal in view space and the distance along the view. What the picture leaves out of a thing,
 * its stand-in has to leave out too, or the thing would shade the ground where nothing is to be seen.
 */
import { InstancedMesh, Mesh, ShaderMaterial, SkinnedMesh, type IUniform, type Material } from 'three';
import { LAYER_OCCLUDERS } from './shared';

/** What the picture leaves out of a thing. */
export interface Cut {
  pars: string;
  /** GLSL that may `discard`, given `vec3 vWorld`, the place of the fragment in the world. */
  test: string;
  /** Held as they are, so that they follow whoever writes them. */
  uniforms: Record<string, IUniform>;
}

/** Only a stand-in that has something cut away needs to know where in the world it is. */
const vertex = (placed: boolean): string => /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vNormal;
varying float vDepth;
${placed ? 'varying vec3 vWorld;' : ''}
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  vNormal = transformedNormal;
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vDepth = -mvPosition.z;
  ${placed ? `vec4 world = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    world = instanceMatrix * world;
  #endif
  vWorld = (modelMatrix * world).xyz;` : ''}
}`;

const fragment = (cut?: Cut): string => /* glsl */ `
varying vec3 vNormal;
varying float vDepth;
${cut ? `varying vec3 vWorld;\n${cut.pars}` : ''}
void main() {
  ${cut ? cut.test : ''}
  gl_FragColor = vec4(normalize(vNormal), vDepth);
}`;

const material = (cut?: Cut): ShaderMaterial => new ShaderMaterial({
  name: 'Occluder', uniforms: cut?.uniforms ?? {}, vertexShader: vertex(cut !== undefined), fragmentShader: fragment(cut),
});

/** One per kind of mesh: three.js looks a material's program up anew whenever the kind under it changes. */
interface Kinds { plain: ShaderMaterial; skinned: ShaderMaterial; instanced: ShaderMaterial }
const kinds = (cut?: Cut): Kinds => ({ plain: material(cut), skinned: material(cut), instanced: material(cut) });
const WHOLE = kinds();
/** And per cut, whose uniforms a material holds. The same text is built into one program however many hold it. */
const CUT = new WeakMap<Cut, Kinds>();

function materialsFor(cut?: Cut): Kinds {
  if (!cut) return WHOLE;
  let found = CUT.get(cut);
  if (!found) CUT.set(cut, found = kinds(cut));
  return found;
}

/** Every stand-in there is, so that the pass can have their programs built before it first draws them. */
export const STAND_INS: Mesh[] = [];

function copy(source: Mesh, { plain, skinned, instanced }: Kinds): Mesh<Mesh['geometry'], Material> {
  if (source instanceof SkinnedMesh) {
    const mesh = new SkinnedMesh(source.geometry, skinned);
    mesh.bindMode = source.bindMode;
    mesh.bind(source.skeleton, source.bindMatrix);
    return mesh;
  }
  if (source instanceof InstancedMesh) {
    // Made for none, so that no matrices of its own are allocated.
    const mesh = new InstancedMesh(source.geometry, instanced, 0);
    mesh.instanceMatrix = source.instanceMatrix;
    mesh.count = source.count;
    mesh.onBeforeRender = () => {
      mesh.count = source.count;
    };
    return mesh;
  }
  return new Mesh(source.geometry, plain);
}

/** A plain stand-in for `source` that only the pass looking for creases draws. */
export function occluder(source: Mesh, cut?: Cut): Mesh {
  const stand = copy(source, materialsFor(cut));
  stand.layers.set(LAYER_OCCLUDERS);
  stand.frustumCulled = source.frustumCulled;
  source.add(stand);
  STAND_INS.push(stand);
  return stand;
}
