import { Vector3, type Scene } from 'three';
import type { Fx } from '../core/contracts';
import { chipGeometry } from './fx/chips';
import { Flash } from './fx/flash';
import { gearGeometry } from './fx/gears';
import { Particles } from './fx/particles';
import { Emitter, FX_COLOR, FX_LIGHT, type Burst } from './fx/recipes';
import { solidMaterial, Solids } from './fx/solids';
import { Trail } from './fx/trail';

const FLAT_PARTICLES = 720;
const GEARS = 40;
const CHIPS = 120;
/** How many gears or chips may be about with few particles. */
const FEW_SOLIDS = 6;

export function createFx(scene: Scene): Fx {
  const particles = new Particles(FLAT_PARTICLES);
  // One program for both.
  const material = solidMaterial();
  const gears = new Solids(gearGeometry(), material, GEARS, Math.PI / 2, 1);
  const chips = new Solids(chipGeometry(), material, CHIPS, 0, 0.5);
  const trails = [new Trail(), new Trail()] as const;
  const emitter = new Emitter(particles, gears, chips);
  const flash = new Flash();
  scene.add(particles.mesh, gears.mesh, chips.mesh, trails[0].mesh, trails[1].mesh);
  // The caller's place is copied: a kind may move it about while it is built.
  const burst: Burst = { at: new Vector3(), dx: 0, dy: 1, dz: 0, scale: 1, color: 0 };

  return {
    burst(kind, at, opts) {
      const dir = opts?.dir;
      const length = dir ? dir.length() : 0;
      burst.at.copy(at);
      burst.dx = dir && length > 0 ? dir.x / length : 0;
      burst.dy = dir && length > 0 ? dir.y / length : 1;
      burst.dz = dir && length > 0 ? dir.z / length : 0;
      burst.scale = opts?.scale ?? 1;
      burst.color = opts?.color ?? FX_COLOR[kind];
      const light = FX_LIGHT[kind];
      // Gears and fire keep their own light whatever colour the pieces are.
      if (light !== undefined) flash.light(at, kind === 'gears' ? FX_COLOR.impactLight : burst.color, light * burst.scale);
      emitter.burst(kind, burst);
    },
    trail(who, tip, base, on, color) {
      trails[who].set(tip, base, on, color);
    },
    setAmount(amount) {
      emitter.few = amount === 'few';
      gears.limit = emitter.few ? FEW_SOLIDS : GEARS;
      chips.limit = emitter.few ? FEW_SOLIDS : CHIPS;
    },
    update(dt) {
      particles.update(dt);
      gears.update(dt);
      chips.update(dt);
      trails[0].update(dt);
      trails[1].update(dt);
      flash.update(dt);
    },
    clear() {
      particles.clear();
      gears.clear();
      chips.clear();
      trails[0].clear();
      trails[1].clear();
      flash.clear();
    },
  };
}
