import { Vector3 } from 'three';
import { angleDelta, clamp, clamp01, lerp, lerpAngle, smoothstep, wrapAngle } from '../core/math';
import { THROW_AT } from '../sim/constants';
import { FIGHTERS } from '../sim/fighters';
import type { SimFighter } from '../sim/state';
import type { Animator, CinematicPose, Expression, FighterModel } from '../core/contracts';
import type { FighterAction, FighterState, MoveDef, MoveSlot } from '../core/types';
import { blendPose, BodyPoser } from './bodyPose';
import type { Reach } from './bodyPose';
import { BROKEN_TICKS } from './stepPoses';
import { PLAIN_THROW } from './throwPoses';
import type { Grip, ThrowLook } from './throwPoses';
import { B, RIG_BONES } from './bones';
import { Carry, Footing, keepOnFloor, layTip } from './ground';
import { rigOf } from './model';
import type { MotionLibrary } from './motion';
import { createPose, Solver } from './solver';
import type { PoseBuffer } from './solver';
import type { FighterStyle, Variant } from './style';

const BLEND_TICKS: Partial<Record<FighterAction, number>> = { ultCast: 3, hit: 1, guardHit: 1, launched: 2, splat: 4, guard: 4, down: 8, idle: 6, run: 5, win: 6, lose: 6, sidestep: 3, roll: 4, grab: 2, throwing: 3, held: 2 };
/** Into a swing: short enough never to hide its contact. */
const SWING_BLEND = { light: 3, heavy: 4 } as const;
/** Out of a swing into anything but another: the arms come from farther away than out of a stance. */
const SWUNG_BLEND = 6;
/** Out of a throw, and off it into the air, the bodies are far from where they go next. */
const THROWN_BLEND = 6;
const OUT_OF_SWING: readonly FighterAction[] = ['guard', 'jump', 'dash'];
const CHASE_BLEND = 4;
const AIR_MOVES: readonly MoveSlot[] = ['air1', 'air2', 'air3', 'air4', 'slam'];
/** Below this height a thrown body comes down onto its lowest point; above it, it is where a blow in the air meets it. */
const SETTLE_HEIGHT = 1.4;
/** Lower than this a fighter stands. */
const ON_FLOOR = 0.02;
/** Ticks of a splat the body shivers on the wall before it slides. */
const SHIVER_TICKS = 14;
/** The fight turns a fighter round at once; the body is seen to turn, half way round in five ticks. */
const TURN = Math.PI / 5;
/** Ticks of flight by which the thrown are back where the simulation has them, and in which they settle onto the floor again. */
const LET_GO_TICKS = 20;
/** Metres a wrist stays short of what it holds. */
const WRIST_GAP = 0.05;
/** Metres the end of a weapon or a fist comes in a tick, but for a blow of its own. */
const TIP_PACE = 0.5;
/** Nobody gets this far in a frame: they have been put somewhere else. */
const ELSEWHERE = 1.5;
const EXPRESSION: Record<FighterAction, Expression> = {
  intro: 'calm', idle: 'calm', run: 'calm', jump: 'calm', fall: 'calm', land: 'calm', dash: 'fierce', attack: 'fierce', guard: 'fierce',
  splat: 'hurt', slip: 'fierce', sidestep: 'fierce', roll: 'fierce', grab: 'fierce', throwing: 'fierce', held: 'hurt', glide: 'calm', hover: 'fierce',
  guardHit: 'hurt', stagger: 'hurt', perfectGuard: 'smile', hit: 'hurt', launched: 'hurt', down: 'closed', getup: 'closed',
  ultPose: 'fierce', ultCast: 'shout', ultVictim: 'hurt', win: 'smile', lose: 'closed',
};
const CINE_EXPRESSION: Record<CinematicPose, Expression> = {
  sign: 'fierce', charge: 'fierce', release: 'shout', strike: 'shout', finish: 'fierce', victim: 'hurt', victimAir: 'hurt', aftermath: 'calm',
};
const TREMBLES: readonly FighterAction[] = ['hit', 'launched', 'splat', 'guardHit', 'stagger', 'held', 'ultVictim'];
/** Turned to face each other with their arms out, or the hands would miss. */
const FACE_UP: readonly FighterAction[] = ['held', 'throwing'];

function copyPose(from: PoseBuffer, to: PoseBuffer): void {
  to.q.set(from.q);
  to.hips.copy(from.hips);
}

/** The speed of a swing, fixed when it starts. Stand-in states from outside the sim have none. */
const hasteOf = (f: FighterState): number => (f as Partial<SimFighter>).haste ?? 1;
/** The first tick on which a swing can hit. */
const contactTick = (f: FighterState, def: MoveDef): number => Math.round(def.startup / hasteOf(f));

/** How far a swing is along its own keys. The recovery always runs at normal speed. */
export function moveClock(f: FighterState, tick: number): number {
  if (f.action !== 'attack' || !f.move) return tick;
  const def = FIGHTERS[f.id].moves[f.move]!;
  const { startup, active } = def;
  const haste = hasteOf(f);
  const hit = contactTick(f, def);
  const swung = hit + Math.round(active / haste);
  if (tick <= hit) return (tick * startup) / hit;
  if (tick <= swung) return startup + ((tick - hit) * active) / (swung - hit);
  return startup + active + tick - swung;
}

/** An animator of this package, which can be told who is at the other end of a throw. */
export interface StyledAnimator extends Animator {
  readonly throwLook: ThrowLook;
  hold(other: { model: FighterModel; animator: Animator } | null): void;
}

export const isStyled = (animator: Animator): animator is StyledAnimator => 'hold' in animator;

/** Where a thrown body has been put by the one who holds it: from its own place, and turned. */
function pathAt(look: ThrowLook, tick: number, out: Vector3): number {
  const steps = look.victim;
  let i = 0;
  while (i < steps.length - 2 && steps[i + 1]!.t <= tick) i++;
  const a = steps[i]!;
  const b = steps[i + 1]!;
  const k = smoothstep(clamp01((tick - a.t) / (b.t - a.t)));
  out.set(lerp(a.at[0], b.at[0], k), lerp(a.at[1], b.at[1], k), lerp(a.at[2], b.at[2], k));
  return lerp(a.yaw, b.yaw, k);
}

export function createStyledAnimator(model: FighterModel, lib: MotionLibrary, style: FighterStyle): StyledAnimator {
  const { rig, setPoseHidesWeapon, setStanding, shoeAhead } = rigOf(model);
  const solver = new Solver(rig);
  const poser = new BodyPoser(model.id, rig, lib, solver, style);
  const out = createPose();
  const from = createPose();
  const target = createPose();
  // The end of the weapon in the hand's own space: it hangs from a holder that never moves there.
  const { weaponTip } = model;
  const holder = weaponTip.parent!;
  const tip = weaponTip.position.clone().applyQuaternion(holder.quaternion).add(holder.position);
  const carry = new Carry(solver, tip);
  const footing = new Footing(solver, style, rig, model.id, shoeAhead);

  let cine: CinematicPose | null = null;
  let cineT = 0;
  let lastCine: CinematicPose | null = null;
  let lastState: FighterState['action'] | null = null;
  let lastMove: FighterState['move'] = null;
  let lastTick = 0;
  let lastHp = 0;
  let lastForm: FighterAction | Variant | null = null;
  let blend = 1;
  let blendTicks = 5;
  let clock = 0;
  let expression: Expression | null = null;
  let partner: { model: FighterModel; animator: Animator } | null = null;
  const throwLook = style.throwing ?? PLAIN_THROW;
  const gear = style.gear?.(rig.skinBones);
  // The picture's own place for one who is held or was just thrown, over the simulated one.
  const shift = new Vector3();
  const lifted = new Vector3();
  const point = new Vector3();
  let shiftTurn = 0;
  let letGo = 1;
  let broken = false;

  /** Where each hand takes hold of the other, in this fighter's own space. */
  const grip = (grips: readonly Grip[], tick: number): void => {
    const { root } = model;
    const cos = Math.cos(root.rotation.y);
    const sin = Math.sin(root.rotation.y);
    for (let i = 0; i < grips.length; i++) {
      const g = grips[i]!;
      const bone = partner!.model.bones[g.bone];
      const reach: Reach = poser.reaches[g.side === 'L' ? 0 : 1];
      reach.weight = smoothstep(clamp01((tick + 1) / 3)) * (1 - smoothstep(clamp01((tick - g.until) / 4)));
      bone.getWorldPosition(point).sub(root.position);
      reach.at.set(cos * point.x - sin * point.z + g.off[0], point.y + g.off[1], sin * point.x + cos * point.z - g.off[2]);
      // The wrist stays a hand's width short of what the fingers close on.
      reach.at.z -= WRIST_GAP;
    }
  };

  const express = (e: Expression): void => {
    if (e === expression) return;
    expression = e;
    model.setExpression(e);
  };

  return {
    throwLook,
    hold(other) {
      partner = other;
    },
    setCinematicPose(name, t) {
      cine = name;
      cineT = t;
    },
    update(prev, now, alpha, dt) {
      clock += dt;
      const ticks = dt * 60;
      let apart = true;
      const continuing = prev.action === now.action && prev.move === now.move && now.actionTick >= prev.actionTick;
      // Stand-in states from outside the sim have none of the sim's own notes.
      const sim = now as Partial<SimFighter>;
      const chasing = now.action === 'jump' && (sim.chaseLeft ?? 0) > 0;
      // Standing right after a throw without having seen it through: the two were pushed apart.
      if (now.action !== 'idle') broken = false;
      else if ((lastState === 'held' || lastState === 'grab' || (lastState === 'throwing' && lastTick < THROW_AT)) && (sim.pushTicks ?? 0) > 0) broken = true;
      if (broken && now.actionTick >= BROKEN_TICKS) broken = false;
      const form = chasing ? 'chase' : now.action === 'stagger' && now.y > ON_FLOOR ? 'dropped' : broken ? 'broken' : now.action;
      const launched = now.action === 'launched';
      const tick = continuing ? lerp(prev.actionTick, now.actionTick, alpha) : now.actionTick;
      // A second blow can land before the action tick has moved, and then only the health shows it.
      const struckAgain = now.hp < lastHp && (now.action === 'hit' || now.action === 'guardHit');
      const changed = cine !== lastCine || struckAgain
        || (!cine && (form !== lastForm || now.move !== lastMove || now.actionTick < lastTick));
      // Let go by the wall with no new blow: the sim restarts the action tick there too.
      const offWall = launched && lastState === 'splat' && now.hp >= lastHp;
      // In the air, the health shows a second blow that lands before the action tick has moved.
      const blown = launched && !offWall && (now.hp < lastHp || lastState !== 'launched' || now.actionTick < lastTick);
      const swung = lastState === 'attack';
      // The camera cuts away from a cinematic, and with it the bodies go to their places in the fight.
      const released = !cine && lastCine !== null;
      const def = now.action === 'attack' && now.move ? FIGHTERS[now.id].moves[now.move] : undefined;
      const { root } = model;
      // A round starts in its pose, and a slip appears out of nowhere: nothing of the last pose in either.
      const cut = lastState === null || ((now.action === 'intro' || now.action === 'slip') && (changed || blown));
      const stood = lastForm === 'idle' && lastCine === null && blend === 1;
      if (changed || blown) {
        copyPose(out, from);
        blend = cut ? 1 : 0;
        blendTicks = cine || offWall ? 6 : chasing ? CHASE_BLEND : def ? SWING_BLEND[def.strength === 'light' ? 'light' : 'heavy']
          : swung && OUT_OF_SWING.includes(now.action) ? SWUNG_BLEND
          : (lastForm === 'held' && launched) || lastForm === 'broken' || lastForm === 'throwing' ? THROWN_BLEND
          : form === 'broken' ? 3 : (now.action === 'roll' ? style.roll?.blend : undefined) ?? BLEND_TICKS[now.action] ?? 4;
        if (now.action === 'hit') poser.nextHit(now.vx, now.vz, now.facing);
      }
      if (blown) poser.air.blow(now.vx, now.vz, now.facing);
      else if (offWall) poser.air.drop();
      else if (!launched && now.action !== 'splat') poser.air.clear();
      // Driven into the floor: thrown up again from it, or knocked off it by a blow that drives down.
      if (launched && now.y <= 0.05 && now.vy > 0 && ((prev.action === 'launched' && prev.vy < 0)
        || (blown && sim.bounced === true && (prev as Partial<SimFighter>).bounced !== true))) {
        poser.air.bounce(now.actionTick);
      }
      lastCine = cine;
      lastState = now.action;
      lastMove = now.move;
      lastTick = now.actionTick;
      lastHp = now.hp;
      lastForm = form;

      // The one held is put where the thrower's hands are; let go, they drift back to where the simulation has them.
      const captor = partner && isStyled(partner.animator) ? partner.animator.throwLook : PLAIN_THROW;
      if (cine) letGo = 1;
      else if (now.action === 'held') {
        poser.heldBy(captor);
        shiftTurn = pathAt(captor, tick, lifted);
        // The path is written as the thrower sees it, who faces the other way.
        const cos = Math.cos(now.facing + Math.PI);
        const sin = Math.sin(now.facing + Math.PI);
        shift.set(cos * lifted.x + sin * lifted.z, lifted.y, cos * lifted.z - sin * lifted.x);
        letGo = 0;
      } else if (letGo < 1) {
        letGo = launched ? Math.max(letGo, tick / LET_GO_TICKS) : letGo + ticks / THROWN_BLEND;
      }
      const carried = 1 - smoothstep(clamp01(letGo));
      // During a cinematic the director owns the root; otherwise it follows the sim.
      if (!cine) {
        // Nobody is ever on the way of a slip.
        const share = now.action === 'slip' && prev.action !== 'slip' ? 1 : alpha;
        const x = lerp(prev.x, now.x, share) + shift.x * carried;
        const z = lerp(prev.z, now.z, share) + shift.z * carried;
        apart = cut || released || Math.hypot(x - root.position.x, z - root.position.z) > ELSEWHERE;
        root.position.set(x, lerp(prev.y, now.y, share) + shift.y * carried, z);
        const facing = lerpAngle(prev.facing, now.facing, share) + shiftTurn * carried;
        const off = angleDelta(root.rotation.y, facing);
        // A blow has to be round on the first picture of the tick it can hit, however little of a tick a picture is.
        const left = def ? contactTick(now, def) - 1 - tick : Infinity;
        const pace = FACE_UP.includes(now.action) ? TURN * 2 : TURN;
        const most = left <= 0 ? Math.PI : Math.max(pace * ticks, (Math.abs(off) * ticks) / (left + ticks));
        root.rotation.y = apart ? facing : wrapAngle(root.rotation.y + clamp(off, -most, most));
      }

      const { y } = root.position;
      const at = moveClock(now, tick);
      poser.side = now.stepSide ?? 1;
      poser.reaches[0].weight = poser.reaches[1].weight = 0;
      if (!cine && partner && FACE_UP.includes(now.action)) grip(now.action === 'throwing' ? throwLook.grips : captor.clutch, tick);
      if (cine) poser.cinematic(cine, cineT, target);
      else if (launched) poser.aloft(at, now.vy, target);
      else poser.state(form, now.move, at, target);

      // Round the floor or in someone's hands, in the air, going somewhere or lying down; else on their own two feet.
      const thrown = !cine && (launched || now.action === 'held' || now.action === 'roll');
      const grounded = cine ? cine !== 'victimAir' : now.y <= ON_FLOOR;
      const moving = !cine && (now.action === 'run' || now.action === 'dash' || now.action === 'splat' || now.action === 'sidestep' || broken
        || (now.move !== null ? AIR_MOVES.includes(now.move) || style.aloft?.includes(now.move) === true
          : now.action === 'intro' && style.aloft?.includes('intro') === true));
      const fallen = !cine && (now.action === 'down' || now.action === 'getup');
      const afoot = grounded && !thrown && !moving && !fallen;
      const waits = !cine && form === 'idle';
      if (!afoot || cut) footing.drop();
      else if (changed || blown) footing.leave(from, stood, blendTicks, def ? contactTick(now, def) - 1 : Infinity);

      blend = Math.min(1, blend + ticks / blendTicks);
      if (blend < 1) blendPose(from, target, smoothstep(clamp01(blend)), out);
      else copyPose(target, out);

      if (launched && !cine) {
        // Out of a throw the body is where the hands had it, and comes onto its lowest point as it flies.
        keepOnFloor(solver, rig, out, y, (1 - clamp01(y / SETTLE_HEIGHT)) * (1 - carried), false, style.solids, now.id, shoeAhead);
      } else if (!cine && now.action === 'held') {
        keepOnFloor(solver, rig, out, y, 0, false, style.solids, now.id, shoeAhead);
      } else if (!cine && now.action === 'roll') {
        // All the way round the floor, on whatever is lowest.
        keepOnFloor(solver, rig, out, 0, smoothstep(blend), false, style.solids, now.id, shoeAhead);
      } else if (grounded) {
        // A gap left by the last pose closes as that pose fades.
        keepOnFloor(solver, rig, out, 0, moving ? 0 : smoothstep(blend), afoot, style.solids, now.id, shoeAhead);
        if (afoot) footing.step(out, target, smoothstep(blend), ticks, poser.lifts);
      }
      // A blow's own swing goes as fast as it must, and before the first round her blade stands on the floor.
      if (!cine && !def && now.action !== 'intro') {
        if (!apart) carry.hold(out, root.rotation.y, TIP_PACE * ticks);
        layTip(solver, out, tip, y);
      }
      carry.note(out, root.rotation.y);

      for (let i = 0; i < RIG_BONES; i++) rig.bones[i].quaternion.fromArray(out.q, i * 4);
      const hips = rig.bones[B.hips].position.copy(out.hips);
      // Hit-stop holds the action tick still; the struck fighter shivers meanwhile.
      const held = continuing && prev.actionTick === now.actionTick && TREMBLES.includes(now.action);
      if (!cine && (held || (now.action === 'splat' && at < SHIVER_TICKS))) {
        hips.x += Math.sin(clock * 95) * 0.014;
        hips.z += Math.sin(clock * 71) * 0.008;
      }

      gear?.(cine ?? now.action, cine ? null : now.move, cine ? cineT : at, clock);
      setPoseHidesWeapon(poser.weaponHidden);
      // Not while the fight is stopped, as it is when somebody calls an ultimate.
      setStanding(waits && now.actionTick > prev.actionTick);
      if (style.open) model.setWeaponOpen(style.open(cine ?? now.action, now.move, cine ? cineT : at), style.spin?.(cine ?? now.action, cine ? cineT : at));
      if (cine) express(CINE_EXPRESSION[cine]);
      else {
        const shouting = def !== undefined && def.strength !== 'light' && at >= def.startup - 2 && at < def.startup + def.active + 6;
        const heaving = now.action === 'throwing' && tick >= 18 && tick <= 28;
        express(shouting || heaving ? 'shout' : EXPRESSION[now.action]);
      }
    },
  };
}
