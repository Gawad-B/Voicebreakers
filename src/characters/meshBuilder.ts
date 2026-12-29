import { BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute, Vector3 } from 'three';
import { creases } from './creases';
import { MATERIAL, materialOf, SELF_LIT, SHADES } from './materials';
import { thinness } from './thinness';

export { SHIRT_WHITE, SLEEVE_WHITE } from './materials';

/** Two bone influences: bone a, bone b, weight of b. */
export type Skin = readonly [number, number, number];
export const rigid = (bone: number): Skin => [bone, bone, 0];

/** No seam near: far enough that no stitch is ever drawn there. */
export const NO_SEAM = 1;

/** What a vertex may carry besides its place, colour and bones. */
export interface VertexExtra {
  /**
   * Metres to the nearest stitched line and along it. For hair: how far toward the tip, 0..1, and for drawn hair in
   * `along` the lock's number, from which its strands are drawn, plus how far toward the tip it shines, 0 being nowhere.
   */
  seam?: number;
  along?: number;
  /** A vertex at the same place that shades as one with this one. */
  twin?: number;
  /** The normal of the plain limb under cloth: the light sees mostly this. */
  plain?: Vector3;
  /**
   * At least this thin, 0..1, where the builder knows: toward the tip of a lock, near the hem of loose cloth. Drawn hair,
   * which lets no light through, says here how far across its lock the vertex lies, -1..1.
   */
  thin?: number;
  /** Shade laid on by hand, for a drawn colour: 1 none, 0 deep in it. The border runs where it passes 0.45. */
  paint?: number;
}

/** Turns normals toward a smooth shape; returns how much, 0..1. */
export type NormalShape = (at: Vector3, out: Vector3) => number;

const NONE: VertexExtra = {};
/** How far the light's normal leans from the folds toward the plain limb. */
const PLAIN = 0.85;

const cache = new Map<number, Color>();
export function tint(hex: number): Color {
  let c = cache.get(hex);
  if (!c) cache.set(hex, (c = new Color(hex)));
  return c;
}

export class MeshBuilder {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly joints: number[] = [];
  private readonly weights: number[] = [];
  /** Material, glow, line width. */
  private readonly surf: number[] = [];
  private readonly seam: number[] = [];
  private readonly thin: number[] = [];
  private readonly paint: number[] = [];
  /** The colour in the shade of what is drawn, black for the rest. */
  private readonly shade: number[] = [];
  private drawn = 0;
  private readonly group: number[] = [];
  private readonly plain: { id: number; normal: Vector3 }[] = [];
  private readonly shapes: { from: number; to: number; shape: NormalShape }[] = [];
  private readonly index: number[] = [];

  private readonly pivot = new Vector3();
  private scale = 1;
  /** Share of the full line width, for what is added from now on. */
  line = 1;
  /** Skin added while this is on is the face: smooth shade and none from the shadow map. */
  face = false;

  /** Everything `build` adds is enlarged by `scale` about `pivot`. */
  scaled<T>(pivot: Vector3, scale: number, build: () => T): T {
    this.pivot.copy(pivot);
    this.scale = scale;
    const result = build();
    this.scale = 1;
    return result;
  }

  /** Where a point ends up under the current scaling, for bones that must match the mesh. */
  place(p: Vector3): Vector3 {
    return p.clone().sub(this.pivot).multiplyScalar(this.scale).add(this.pivot);
  }

  vertex(p: Vector3, color: number, skin: Skin, glow = 0, extra: VertexExtra = NONE): number {
    const c = tint(color);
    const at = this.scale === 1 ? p : this.place(p);
    const id = this.pos.length / 3;
    this.pos.push(at.x, at.y, at.z);
    this.col.push(c.r, c.g, c.b);
    this.joints.push(skin[0], skin[1], 0, 0);
    this.weights.push(1 - skin[2], skin[2], 0, 0);
    const material = materialOf(color);
    // A negative glow is a cloth's own light.
    this.surf.push(this.face && material === MATERIAL.skin ? MATERIAL.face : material, glow || -(SELF_LIT.get(color) ?? 0), this.line);
    this.seam.push(extra.seam ?? NO_SEAM, extra.along ?? 0);
    this.thin.push(extra.thin ?? 0);
    this.paint.push(extra.paint ?? 1);
    const shade = SHADES.get(color);
    if (shade === undefined) this.shade.push(0, 0, 0);
    else {
      const s = tint(shade);
      this.shade.push(s.r, s.g, s.b);
      this.drawn++;
    }
    this.group.push(extra.twin ?? id);
    if (extra.plain) this.plain.push({ id, normal: extra.plain.clone() });
    return id;
  }

  tri(a: number, b: number, c: number): void { this.index.push(a, b, c); }
  /** Corners in counter-clockwise order seen from outside. */
  quad(a: number, b: number, c: number, d: number): void { this.index.push(a, b, c, a, c, d); }

  /** Vertices added by `build` take their normals partly from `shape`, given the place before scaling. */
  shaped<T>(shape: NormalShape, build: () => T): T {
    const from = this.pos.length / 3;
    const result = build();
    const unscaled = new Vector3();
    const { pivot, scale } = this;
    const held = pivot.clone();
    this.shapes.push({
      from, to: this.pos.length / 3,
      shape: scale === 1 ? shape : (at, out) => shape(unscaled.copy(at).sub(held).divideScalar(scale).add(held), out),
    });
    return result;
  }

  get triangles(): number { return this.index.length / 3; }

  build(): BufferGeometry {
    const count = this.pos.length / 3;
    const { bare, normals } = this.normals();
    const place = this.places();
    // What is drawn has its shade painted, and no light goes through it: neither is worked out for a body that is all so.
    const all = this.drawn === count;
    const shade = all ? null : creases(this.pos, normals, this.index);
    // The bend is read from the true shape: the egg the face is shaded as would iron the nose flat.
    const bent = all ? null : thinness(this.pos, merged(bare, place), this.index, place, (i) => this.isSkin(i));
    const surf = new Float32Array(count * 4);
    const thin = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      surf[i * 4] = this.surf[i * 3]!;
      surf[i * 4 + 1] = this.surf[i * 3 + 1]!;
      surf[i * 4 + 2] = shade && !this.isDrawn(i) ? Math.min(shade[i]!, this.paint[i]!) : this.paint[i]!;
      surf[i * 4 + 3] = this.surf[i * 3 + 2]!;
      // Light comes through flesh, hair and cloth, never through leather or metal.
      const material = this.surf[i * 3]!;
      if (this.isSkin(i)) thin[i] = Math.max(bent?.[i] ?? 0, this.thin[i]!);
      else if (material === MATERIAL.hair || material === MATERIAL.cloth) thin[i] = this.thin[i]!;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.lightNormals(normals), 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new Uint16BufferAttribute(this.joints, 4));
    g.setAttribute('skinWeight', new Float32BufferAttribute(this.weights, 4));
    g.setAttribute('aSurf', new Float32BufferAttribute(surf, 4));
    g.setAttribute('aThin', new Float32BufferAttribute(thin, 1));
    g.setAttribute('aSeam', new Float32BufferAttribute(this.seam, 2));
    // Without it a vertex reads black, which means: not drawn.
    if (this.drawn > 0) g.setAttribute('aShade', new Float32BufferAttribute(this.shade, 3));
    g.setAttribute('aHull', new Float32BufferAttribute(merged(normals, place), 3));
    g.setIndex(this.index);
    return g;
  }

  /** Smooth over every face that meets a vertex or its twins. */
  private normals(): { bare: Float32Array; normals: Float32Array } {
    const { pos, index, group } = this;
    const sum = new Float32Array(pos.length);
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i]! * 3;
      const b = index[i + 1]! * 3;
      const c = index[i + 2]! * 3;
      const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!;
      const vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) {
        const at = group[index[i + k]!]! * 3;
        sum[at] = sum[at]! + nx;
        sum[at + 1] = sum[at + 1]! + ny;
        sum[at + 2] = sum[at + 2]! + nz;
      }
    }
    const out = new Float32Array(pos.length);
    const n = new Vector3();
    for (let i = 0; i < group.length; i++) {
      n.fromArray(sum, group[i]! * 3);
      if (n.lengthSq() < 1e-20) n.set(0, 1, 0);
      n.normalize().toArray(out, i * 3);
    }
    const bare = out.slice();
    const at = new Vector3();
    const smooth = new Vector3();
    for (const { from, to, shape } of this.shapes) {
      for (let i = from; i < to; i++) {
        const weight = shape(at.fromArray(pos, i * 3), smooth);
        n.fromArray(out, i * 3).lerp(smooth, weight).normalize().toArray(out, i * 3);
      }
    }
    return { bare, normals: out };
  }

  private lightNormals(normals: Float32Array): Float32Array {
    const out = normals.slice();
    const n = new Vector3();
    for (const { id, normal } of this.plain) n.fromArray(out, id * 3).lerp(normal, PLAIN).normalize().toArray(out, id * 3);
    return out;
  }

  private isDrawn(vertex: number): boolean {
    return this.shade[vertex * 3]! + this.shade[vertex * 3 + 1]! + this.shade[vertex * 3 + 2]! > 0;
  }

  private isSkin(vertex: number): boolean {
    const material = this.surf[vertex * 3];
    return material === MATERIAL.skin || material === MATERIAL.face;
  }

  /** Numbers the places: vertices at one place get the same one. */
  private places(): Int32Array {
    const { pos } = this;
    const found = new Map<string, number>();
    const place = new Int32Array(pos.length / 3);
    for (let i = 0; i < place.length; i++) {
      const key = `${Math.round(pos[i * 3]! * 2000)},${Math.round(pos[i * 3 + 1]! * 2000)},${Math.round(pos[i * 3 + 2]! * 2000)}`;
      let at = found.get(key);
      if (at === undefined) found.set(key, (at = found.size));
      place[i] = at;
    }
    return place;
  }
}

/**
 * One normal for all vertices at a place: the way the line is pushed out, so that hard edges do not split it, and
 * what a cap or an edge bends like.
 */
function merged(normals: Float32Array, place: Int32Array): Float32Array {
  const sums = new Float32Array(place.length * 3);
  for (let i = 0; i < normals.length; i++) {
    const at = place[Math.floor(i / 3)]! * 3 + (i % 3);
    sums[at] = sums[at]! + normals[i]!;
  }
  const out = new Float32Array(normals.length);
  const n = new Vector3();
  for (let i = 0; i < place.length; i++) {
    n.fromArray(sums, place[i]! * 3);
    if (n.lengthSq() < 1e-6) n.fromArray(normals, i * 3);
    n.normalize().toArray(out, i * 3);
  }
  return out;
}
