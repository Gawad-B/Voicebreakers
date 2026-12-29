/** Clothes on a fighter who stands: the canvas stays outside its own lining. */
import { Box3, Color, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SABLE_COLOURS } from '../../src/characters/sable/colours';
import type { FighterId } from '../../src/core/types';
import { wholeBody } from './wholeBody';
import type { WholeBody } from './wholeBody';

vi.mock('../../src/characters/model', () => ({ rigOf: (model: { parts: unknown }) => model.parts }));

type Corners = [number, number, number];
/** One connected piece of the mesh, its vertices in the order they were made. */
interface Piece { vertices: number[]; triangles: Corners[]; box: Box3; colours: Set<number> }

function pieces({ geometry }: WholeBody): Piece[] {
  const index = geometry.getIndex()!;
  const at = geometry.getAttribute('position');
  const paint = geometry.getAttribute('color');
  const colour = new Color();
  const up = Array.from({ length: at.count }, (_, i) => i);
  const top = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  const triangles: Corners[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const t: Corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    triangles.push(t);
    up[top(t[1])] = top(t[0]);
    up[top(t[2])] = top(t[0]);
  }
  const found = new Map<number, Piece>();
  for (let i = 0; i < at.count; i++) {
    let piece = found.get(top(i));
    if (!piece) found.set(top(i), piece = { vertices: [], triangles: [], box: new Box3(), colours: new Set() });
    piece.vertices.push(i);
    piece.box.expandByPoint(new Vector3().fromBufferAttribute(at, i));
    piece.colours.add(colour.fromBufferAttribute(paint, i).getHex());
  }
  for (const t of triangles) found.get(top(t[0]))!.triangles.push(t);
  return [...found.values()];
}

/** The pieces of a colour that reach from below `low` to above `high` as built. */
const long = (body: WholeBody, colour: number, low: number, high: number): Piece[] =>
  pieces(body).filter((p) => p.colours.has(colour) && p.box.min.y < low && p.box.max.y > high);

/** Metres the canvas of a sheet stands outside its lining, where it does so least. Less than nothing: they have changed sides. */
function thickness(body: WholeBody, sheet: Piece): () => number {
  const now = body.points(sheet.vertices);
  // Its first triangle goes from the first vertex across to the second of the next row.
  const wide = Math.max(...sheet.triangles[0]!) - Math.min(...sheet.triangles[0]!) - 1;
  const half = sheet.vertices.length / 2;
  expect(half % wide, 'whole rows').toBe(0);
  const [side, up, off] = [new Vector3(), new Vector3(), new Vector3()];
  return () => {
    const p = now();
    let least = Infinity;
    for (let i = 0; i + wide < half; i++) {
      if (i % wide === wide - 1) continue;
      side.subVectors(p[i + 1]!, p[i]!).cross(up.subVectors(p[i + wide]!, p[i]!)).normalize();
      least = Math.min(least, side.dot(off.subVectors(p[i]!, p[i + half]!)));
    }
    return least;
  };
}

/** A fighter who comes to stand and stays so for two breaths, looked at every few ticks. */
function standing(id: FighterId, look: (body: WholeBody) => () => void): void {
  const body = wholeBody(id);
  const see = look(body);
  for (let t = 0; t <= 240; t++) {
    body.tick('idle', t);
    body.swing();
    if (t >= 30 && t % 30 === 0) see();
  }
}

describe('clothes on a fighter who stands', () => {
  it.each([
    // The apron of Ibo and the coats of Tamsin and Nell have stricter tests of their own: marrow.figure, voss.figure, thimble.figure and the moves.
    ['sable', 'coat', SABLE_COLOURS.slate, 0.4, 0.9, 0],
    ['sable', 'cape', SABLE_COLOURS.slateCape, 1.25, 1.35, 0.003],
  ] as const)("%s's %s stays outside its own lining", (id, _what, colour, low, high, least) => {
    const seen: number[] = [];
    standing(id, (body) => {
      const sheets = long(body, colour, low, high).map((piece) => thickness(body, piece));
      return () => { for (const sheet of sheets) seen.push(sheet()); };
    });
    expect(seen.length).toBeGreaterThan(7);
    expect(Math.min(...seen)).toBeGreaterThan(least);
  });
});
