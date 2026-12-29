/**
 * How open each vertex lies, 0 buried to 1 free, worked out once: every small patch of surface near a vertex and
 * above its tangent plane shuts out some of its light.
 */
const REACH = 0.06;
/** Patches are the triangles of one small cell that face the same way, added up. */
const PATCH = 0.038;
const STRENGTH = 1.5;

const cell = (x: number, y: number, z: number): number => ((x + 512) * 1024 + (y + 512)) * 1024 + z + 512;

export function creases(pos: readonly number[], normals: Float32Array, index: readonly number[]): Float32Array {
  // Sum of area, area-weighted centre and area-weighted normal for each patch.
  const patches = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]! * 3;
    const b = index[i + 1]! * 3;
    const c = index[i + 2]! * 3;
    const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!;
    const vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!;
    const nx = (uy * vz - uz * vy) / 2, ny = (uz * vx - ux * vz) / 2, nz = (ux * vy - uy * vx) / 2;
    const area = Math.hypot(nx, ny, nz);
    if (area < 1e-9) continue;
    const x = (pos[a]! + pos[b]! + pos[c]!) / 3;
    const y = (pos[a + 1]! + pos[b + 1]! + pos[c + 1]!) / 3;
    const z = (pos[a + 2]! + pos[b + 2]! + pos[c + 2]!) / 3;
    const way = (nx * nx >= ny * ny && nx * nx >= nz * nz ? (nx > 0 ? 0 : 1) : ny * ny >= nz * nz ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5);
    const key = cell(Math.floor(x / PATCH), Math.floor(y / PATCH), Math.floor(z / PATCH)) * 6 + way;
    let p = patches.get(key);
    if (!p) patches.set(key, (p = [0, 0, 0, 0, 0, 0, 0]));
    p[0] = p[0]! + area;
    p[1] = p[1]! + x * area;
    p[2] = p[2]! + y * area;
    p[3] = p[3]! + z * area;
    p[4] = p[4]! + nx;
    p[5] = p[5]! + ny;
    p[6] = p[6]! + nz;
  }
  const near = new Map<number, number[]>();
  for (const p of patches.values()) {
    const area = p[0]!;
    const length = Math.hypot(p[4]!, p[5]!, p[6]!) || 1;
    const x = p[1]! / area, y = p[2]! / area, z = p[3]! / area;
    const key = cell(Math.floor(x / REACH), Math.floor(y / REACH), Math.floor(z / REACH));
    let list = near.get(key);
    if (!list) near.set(key, (list = []));
    list.push(x, y, z, p[4]! / length, p[5]! / length, p[6]! / length, area);
  }

  // Packed: the search below reads these millions of times.
  const packed = new Map<number, Float64Array>();
  for (const [key, list] of near) packed.set(key, Float64Array.from(list));

  const open = new Float32Array(pos.length / 3);
  const around: Float64Array[] = [];
  // Vertices about one place facing about one way see about the same.
  const seen = new Map<string, number>();
  for (let v = 0; v < open.length; v++) {
    const i = v * 3;
    const x = pos[i]!, y = pos[i + 1]!, z = pos[i + 2]!;
    const nx = normals[i]!, ny = normals[i + 1]!, nz = normals[i + 2]!;
    const same = `${Math.round(x * 90)},${Math.round(y * 90)},${Math.round(z * 90)},${Math.round(nx * 1.2)},${Math.round(ny * 1.2)},${Math.round(nz * 1.2)}`;
    const known = seen.get(same);
    if (known !== undefined) {
      open[v] = known;
      continue;
    }
    // Only the eight cells on the vertex's side of its own can hold anything in reach.
    const cx = Math.floor(x / REACH - 0.5), cy = Math.floor(y / REACH - 0.5), cz = Math.floor(z / REACH - 0.5);
    around.length = 0;
    for (let k = 0; k < 8; k++) {
      const list = packed.get(cell(cx + (k & 1), cy + ((k >> 1) & 1), cz + (k >> 2)));
      if (list) around.push(list);
    }
    let shut = 0;
    for (const list of around) {
      for (let j = 0; j < list.length; j += 7) {
        const dx = list[j]! - x, dy = list[j + 1]! - y, dz = list[j + 2]! - z;
        const d2 = dx * dx + dy * dy + dz * dz;
        const up = nx * dx + ny * dy + nz * dz;
        if (up <= 0 || d2 > REACH * REACH || d2 < 1e-5) continue;
        const d = Math.sqrt(d2);
        const above = up / d - 0.15;
        const facing = -(list[j + 3]! * dx + list[j + 4]! * dy + list[j + 5]! * dz) / d;
        if (above <= 0 || facing <= 0) continue;
        const area = list[j + 6]!;
        shut += (above * facing * area * (1 - d2 / (REACH * REACH))) / (Math.PI * d2 + area);
      }
    }
    open[v] = Math.max(0, 1 - shut * STRENGTH);
    seen.set(same, open[v]!);
  }
  return smoothed(open, index);
}

/** Averaged with the neighbours, so a crease is a soft shape and not a spot. */
function smoothed(values: Float32Array, index: readonly number[]): Float32Array {
  const sum = values.slice();
  const count = new Float32Array(values.length).fill(1);
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[i + k]!;
      const b = index[i + ((k + 1) % 3)]!;
      sum[a] = sum[a]! + values[b]!;
      count[a] = count[a]! + 1;
      sum[b] = sum[b]! + values[a]!;
      count[b] = count[b]! + 1;
    }
  }
  return sum.map((s, i) => Math.min(1, s / count[i]!));
}
