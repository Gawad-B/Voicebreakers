import { ExtrudeGeometry, Path, Shape } from 'three';

const TEETH = 8;

/** A small brass wheel, one metre in radius, lying in the xy plane. */
export function gearGeometry(): ExtrudeGeometry {
  const shape = new Shape();
  for (let i = 0; i < TEETH * 4; i++) {
    const a = (i / (TEETH * 4)) * Math.PI * 2;
    const r = i % 4 < 2 ? 1 : 0.72;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const hole = new Path();
  hole.absarc(0, 0, 0.32, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return new ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -0.15);
}
