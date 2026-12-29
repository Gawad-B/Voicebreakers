import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { MeshBuilder, rigid } from '../../src/characters/meshBuilder';
import { C } from '../../src/characters/voss/build';
import { buckle, chain, dial, drop, gear, piping, stud } from '../../src/characters/voss/clockwork';
import type { Knot, Seat } from '../../src/characters/voss/clockwork';
import { REACH, weapon } from '../../src/characters/voss/weapon';

const skin = rigid(0);
const v = (x: number, y: number, z = 0): Vector3 => new Vector3(x, y, z);
const seat: Seat = { at: v(0, 0), u: v(1, 0), w: v(0, 1), skin };
const knots = (...at: Vector3[]): Knot[] => at.map((p) => ({ p, skin }));
const zigzag = knots(v(0, 0), v(0.1, 0), v(0.05, -0.07), v(0.16, -0.08, 0.03), v(0.24, -0.01));

function build(make: (b: MeshBuilder) => void): { geometry: BufferGeometry; triangles: number } {
  const b = new MeshBuilder();
  make(b);
  return { geometry: b.build(), triangles: b.triangles };
}

/** Every edge is walked as often one way as the other, and what it holds has its faces outward. */
function expectSolid(geometry: BufferGeometry): void {
  const pos = geometry.getAttribute('position');
  expect([...pos.array].every(Number.isFinite)).toBe(true);
  expect([...geometry.getAttribute('normal').array].every(Number.isFinite)).toBe(true);
  const index = geometry.getIndex()!;
  const places = new Map<string, number>();
  const place = Array.from({ length: pos.count }, (_, i) => {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((n) => Math.round(n * 2e5)).join();
    if (!places.has(key)) places.set(key, places.size);
    return places.get(key)!;
  });
  const walked = new Map<string, number>();
  let volume = 0;
  const p = [new Vector3(), new Vector3(), new Vector3()] as const;
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    ids.forEach((id, k) => p[k]!.fromBufferAttribute(pos, id));
    volume += p[0].dot(new Vector3().crossVectors(p[1], p[2])) / 6;
    for (let k = 0; k < 3; k++) {
      const a = place[ids[k]!]!;
      const b = place[ids[(k + 1) % 3]!]!;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      walked.set(key, (walked.get(key) ?? 0) + (a < b ? 1 : -1));
    }
  }
  expect([...walked.values()].filter((n) => n !== 0).length).toBe(0);
  expect(volume).toBeGreaterThan(0);
}

const PARTS: Record<string, [(b: MeshBuilder) => void, number]> = {
  'a 9 cm gear': [(b) => gear(b, seat, { radius: 0.045, teeth: 12, depth: 0.012 }), 700],
  'a 6 cm gear': [(b) => gear(b, seat, { radius: 0.03, teeth: 10, depth: 0.008 }), 450],
  'a gear with a star': [(b) => gear(b, seat, { radius: 0.035, teeth: 8, depth: 0.01, star: true }), 500],
  'a dial': [(b) => dial(b, seat, { radius: 0.0375, depth: 0.014, hour: 10, minute: 10 }), 900],
  'a chain': [(b) => chain(b, zigzag, 0.014), 1200],
  'a cord with sharp corners': [(b) => piping(b, zigzag, 0.002), 200],
  'a flat band': [(b) => piping(b, zigzag, 0.0045, C.gold, { thickness: 0.0015, toward: v(0, 1) }), 200],
  'a stud': [(b) => stud(b, seat, 0.008), 100],
  'a buckle': [(b) => buckle(b, seat, 0.05, 0.04), 250],
  'a drop': [(b) => drop(b, seat, 0.035), 80],
  'the weapon': [weapon, 6000],
};

describe('her metal', () => {
  for (const [name, [make, limit]] of Object.entries(PARTS)) {
    it(`${name} is closed, faces outward and keeps to ${limit} triangles`, () => {
      const { geometry, triangles } = build(make);
      expectSolid(geometry);
      expect(triangles).toBeLessThanOrEqual(limit);
    });
  }

  it('spaces the links of a chain at about 40 triangles each', () => {
    const { triangles } = build((b) => chain(b, knots(v(0, 0), v(0.2, 0)), 0.014));
    const links = triangles / 36;
    expect(Number.isInteger(links)).toBe(true);
    expect(links).toBeGreaterThan(10);
  });

  it('reaches as far as the blade always did, and no further', () => {
    const { geometry } = build(weapon);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(max.z).toBeCloseTo(REACH, 4);
    expect(min.z).toBeGreaterThanOrEqual(-0.2151);
    expect(max.x).toBeCloseTo(-min.x, 3);
    expect(max.x).toBeLessThan(0.045);
  });

  it('lights a thin strip of the honed edge', () => {
    const { geometry } = build(weapon);
    const surf = geometry.getAttribute('aSurf');
    const lit = Array.from({ length: surf.count }, (_, i) => surf.getY(i)).filter((glow) => glow === 1).length;
    expect(lit).toBeGreaterThan(100);
    expect(lit).toBeLessThan(surf.count / 5);
  });
});
