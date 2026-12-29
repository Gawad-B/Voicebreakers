/**
 * How thin the flesh under each vertex is, 0 broad to 1 thin, worked out once from how sharply the surface bends
 * there: a nose, an ear or a finger turns its normal fast, a cheek hardly at all.
 */

/** Change of the normal per metre where it starts to count as thin, and where it is as thin as it gets. */
const BROAD = 20;
const THIN = 120;
/** Edges shorter than this are read as this long, so a sliver of a triangle does not look like a needle. */
const SHORTEST = 0.004;

/**
 * `place` gives vertices at one spot one number, and `normals` one normal to them, so that hard edges and caps bend
 * like the rest. Only triangles that `counts` say something.
 */
export function thinness(
  pos: readonly number[], normals: Float32Array, index: readonly number[], place: Int32Array, counts: (vertex: number) => boolean,
): Float32Array {
  const bend = new Float32Array(place.length);
  const each = (visit: (a: number, b: number) => void): void => {
    for (let i = 0; i < index.length; i += 3) {
      if (!counts(index[i]!)) continue;
      for (let k = 0; k < 3; k++) visit(index[i + k]!, index[i + ((k + 1) % 3)]!);
    }
  };
  each((a, b) => {
    let along = 0;
    let length = 0;
    for (let k = 0; k < 3; k++) {
      const d = pos[b * 3 + k]! - pos[a * 3 + k]!;
      along += (normals[b * 3 + k]! - normals[a * 3 + k]!) * d;
      length += d * d;
    }
    // Only what bulges: the inside of a fold is not thin.
    const here = along / Math.max(length, SHORTEST * SHORTEST);
    for (const v of [place[a]!, place[b]!]) if (here > bend[v]!) bend[v] = here;
  });
  const full = bend.map((value) => {
    const t = Math.min(1, Math.max(0, (value - BROAD) / (THIN - BROAD)));
    return t * t * (3 - 2 * t);
  });
  // Half its own and half its neighbours', so no single triangle shows.
  const sum = new Float32Array(place.length);
  const count = new Float32Array(place.length);
  each((a, b) => {
    const to = place[a]!;
    const from = place[b]!;
    sum[to] = sum[to]! + full[from]!;
    count[to] = count[to]! + 1;
    sum[from] = sum[from]! + full[to]!;
    count[from] = count[from]! + 1;
  });
  return Float32Array.from(place, (v) => (count[v] ? (full[v]! + sum[v]! / count[v]!) / 2 : 0));
}
