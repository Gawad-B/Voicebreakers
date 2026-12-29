/** The pendulum blade while it flies, and the hand that is empty meanwhile. */
import { buildThrownPendulum, release } from '../../characters';
import type { FighterModel } from '../../core/contracts';
import { lerp } from '../../core/math';
import type { FighterAction, ProjectileState } from '../../core/types';
import type { Props } from '../roster/types';

const SPIN = 22;
const GUARDS: readonly FighterAction[] = ['guard', 'guardHit', 'perfectGuard'];

export function tamsinProps(model: FighterModel): Props {
  const pendulum = buildThrownPendulum();
  pendulum.visible = false;

  return {
    objects: [pendulum],
    update(prev, now, i, alpha, dt) {
      let shot: ProjectileState | null = null;
      for (let k = 0; k < now.projectiles.length; k++) {
        const p = now.projectiles[k]!;
        if (p.owner === i && p.kind === 'pendulum') shot = p;
      }
      const f = now.fighters[i];
      pendulum.visible = shot !== null;
      // A blade stays in the hand only for what is done with it while the thrown one is away.
      model.setWeaponVisible(shot === null || (f.action === 'attack' ? f.move !== 'special' : GUARDS.includes(f.action)));
      if (!shot) return;
      let before = shot;
      for (let k = 0; k < prev.projectiles.length; k++) if (prev.projectiles[k]!.id === shot.id) before = prev.projectiles[k]!;
      pendulum.position.set(lerp(before.x, shot.x, alpha), lerp(before.y, shot.y, alpha), lerp(before.z, shot.z, alpha));
      pendulum.rotation.y += dt * SPIN;
    },
    reset() {
      pendulum.visible = false;
    },
    dispose() {
      release(pendulum);
    },
  };
}
