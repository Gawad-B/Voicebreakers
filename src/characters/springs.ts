import { Quaternion, Vector3 } from 'three';
import type { Bone, Object3D } from 'three';
import { lerp } from '../core/math';
import { sway } from './idle';

/** One bone of a chain. */
export interface Link {
  bone: Bone; rest: Quaternion; dir: Vector3; length: number; pos: Vector3; prev: Vector3; head: Vector3; placed: boolean;
  /** In the world, this step: how what it hangs from is turned, where it would point at rest, and where it points. */
  hung: Quaternion; still: Vector3; way: Vector3;
  /** Radians it turns about the way it points, which only a cover asks for. */
  roll: number;
}

/** Keeps the cloth between a chain and one beside it off what moves under it. */
export interface Cover {
  /** The first bone of the other chain, which has as many bones. */
  beside: number;
  /** Called once, while the skeleton is in its rest pose. */
  attach(bones: readonly Bone[]): void;
  /** Called before the chains swing. */
  follow(): void;
  /**
   * Turns the `way` of two links at the same height, their heads placed, out of what lies under the cloth between them, and
   * gives each the `roll` that turns it to the other. The chains go on swinging as if nothing had turned them: a lift that
   * came back to them as speed would throw the cloth off what it lies on, step after step.
   */
  lift(link: Link, beside: Link): void;
}

export interface ChainSpec {
  /** Skin indices, root first. */
  bones: readonly number[];
  /** World rest position of the last bone's tip. */
  end: Vector3;
  /** Pull toward the rest shape per step, 0..1. */
  stiffness: number;
  /** Velocity kept per step, 0..1. */
  damping: number;
  gravity: number;
  maxAngle: number;
  /** Keeps the chain behind (-1) or in front of (+1) its parent, within `slack`. */
  keep?: { side: 1 | -1; slack: number };
  cover?: Cover;
  /** Only for a chain under a cover: the way out, at rest, from what its first link lies on. It never leans in from there. */
  wall?: Vector3;
}

interface Chain {
  /** Its place in the list. */
  index: number; spec: ChainSpec; links: Link[]; anchor: Object3D; anchorInverse: Quaternion;
  /** This step: the way what it hangs from faces, and how far the breeze leans it aside and along that. */
  forward: Vector3; aside: number; along: number;
  /** The chain its cover reaches to, and whether it is one that a cover reaches to. */
  beside: Chain | null; reached: boolean;
  /** For those two: how what it hangs from is turned against its rest, and how far the chain turns along with it this step. */
  facing: Quaternion; carried: Quaternion;
}

const STEP = 1 / 60;
/** Radians a soft chain's tip leans at the height of one of the breeze's two waves. */
const BREEZE = 0.07;
/** The stiffness up to which a chain takes the whole breeze; a stiffer one takes less, by as much as it is stiffer. */
const SOFT = 0.12;
/**
 * How cloth under a cover goes with the body: this share of each step and turn it makes, and all that is over so many metres
 * and radians. A fighter turns about or is thrown into another pose within a tick, and the cloth would be left on the wrong side.
 */
const CARRIED = 0.8;
const LAG = { move: 0.03, turn: 0.05 } as const;
/** What such cloth is over its limits it gives up bit by bit, this share a step, and loses speed by it. */
const EASE = 0.35;
const BRAKE = 0.7;
/** How far off its wall it is held. */
const CLEAR = 0.03;
const target = new Vector3();
const before = new Vector3();
const delta = new Vector3();
const axis = new Vector3();
const swing = new Quaternion();
const rolled = new Quaternion();
const anchorQ = new Quaternion();

export class Springs {
  private readonly chains: Chain[];
  private carry = 0;
  /** Seconds stepped so far: the breeze's own clock. */
  private time = 0;

  /** Call while the skeleton is still in its rest pose. */
  constructor(specs: readonly ChainSpec[], bones: readonly Bone[]) {
    this.chains = specs.map((spec, index): Chain => {
      const world = spec.bones.map((i) => bones[i].getWorldPosition(new Vector3()));
      world.push(spec.end.clone());
      const links = spec.bones.map((i, k): Link => {
        const offset = world[k + 1].clone().sub(world[k]);
        return {
          bone: bones[i], rest: bones[i].quaternion.clone(), dir: offset.clone().normalize(), length: offset.length(),
          pos: world[k + 1].clone(), prev: world[k + 1].clone(), head: world[k].clone(), placed: false,
          hung: new Quaternion(), still: new Vector3(), way: new Vector3(), roll: 0,
        };
      });
      const anchor = bones[spec.bones[0]].parent as Object3D;
      return {
        index, spec, links, anchor, anchorInverse: anchor.getWorldQuaternion(new Quaternion()).invert(),
        forward: new Vector3(), aside: 0, along: 0, beside: null, reached: false, facing: new Quaternion(), carried: new Quaternion(),
      };
    });
    for (const chain of this.chains) {
      const { cover } = chain.spec;
      chain.beside = (cover && this.chains.find((c) => c.spec.bones[0] === cover.beside)) ?? null;
      if (chain.beside) chain.beside.reached = true;
      cover?.attach(bones);
    }
  }

  update(dt: number, floorY: number): void {
    this.carry = Math.min(this.carry + dt, STEP * 4);
    while (this.carry >= STEP) {
      this.carry -= STEP;
      this.time += STEP;
      for (const chain of this.chains) {
        const { beside, links, spec } = chain;
        if (chain.reached) continue;
        this.face(chain);
        if (beside) {
          this.face(beside);
          this.along(chain);
          this.along(beside);
          spec.cover!.follow();
          for (let k = 0; k < links.length; k++) {
            this.hang(chain, k, floorY);
            this.hang(beside, k, floorY);
            spec.cover!.lift(links[k]!, beside.links[k]!);
            this.turn(links[k]!, links[k + 1]);
            this.turn(beside.links[k]!, beside.links[k + 1]);
          }
          continue;
        }
        for (const link of links) {
          this.swing(chain, link);
          this.place(link, floorY);
        }
      }
    }
  }

  private face(chain: Chain): void {
    const { index, spec } = chain;
    // Each chain has waves of its own, set apart by its place in the list and never by chance.
    const phase = index * 2.4;
    const rate = 0.17 + ((index * 0.618) % 1) * 0.14;
    const lean = spec.stiffness > 0 ? (BREEZE / chain.links.length) * Math.min(1, SOFT / spec.stiffness) : 0;
    chain.aside = sway(this.time, rate, phase) * lean;
    chain.along = sway(this.time, rate * 0.8, phase + 1.9) * lean;
    anchorQ.copy(chain.anchor.getWorldQuaternion(chain.links[0]!.hung)).multiply(chain.anchorInverse);
    chain.forward.set(0, 0, 1).applyQuaternion(anchorQ);
  }

  /** Moves a link on by its own speed, pull, weight and the breeze, and leaves where it points then in its `way`. */
  private swing({ spec, forward, aside, along }: Chain, link: Link): void {
    const { head, still, way } = link;
    delta.copy(head);
    link.bone.getWorldPosition(head);
    (link.bone.parent as Object3D).getWorldQuaternion(link.hung);
    still.copy(link.dir).applyQuaternion(swing.copy(link.hung).multiply(link.rest));
    // A jump in position (round reset, teleport) carries the particle along instead of whipping it.
    if (!link.placed || delta.sub(head).lengthSq() > 0.25) {
      link.pos.copy(head).addScaledVector(still, link.length);
      link.prev.copy(link.pos);
      link.placed = true;
    }
    delta.copy(link.pos).sub(link.prev).multiplyScalar(spec.damping);
    link.prev.copy(link.pos);
    target.copy(head).addScaledVector(still, link.length);
    link.pos.add(delta);
    link.pos.addScaledVector(target.sub(link.pos), spec.stiffness);
    link.pos.y -= spec.gravity * STEP * STEP;
    // Pushed as hard as it takes to lean by that much against the chain's own pull and weight.
    const give = spec.stiffness * link.length + Math.max(0, spec.gravity) * STEP * STEP;
    link.pos.x += (forward.z * aside + forward.x * along) * give;
    link.pos.z += (forward.z * along - forward.x * aside) * give;

    way.copy(link.pos).sub(head).normalize();
    if (spec.keep) {
      const wrong = way.dot(forward) * -spec.keep.side - spec.keep.slack;
      if (wrong > 0) way.addScaledVector(forward, wrong * spec.keep.side).normalize();
    }
    const angle = still.angleTo(way);
    if (angle > spec.maxAngle) {
      axis.crossVectors(still, way).normalize();
      way.copy(still).applyAxisAngle(axis, spec.maxAngle);
    }
  }

  /** Puts a link where it points and turns its bone that way. */
  private place({ bone, rest, length, pos, head, hung, still, way }: Link, floorY: number): void {
    pos.copy(head).addScaledVector(way, length);
    if (pos.y < floorY) pos.y = floorY;
    swing.setFromUnitVectors(still, way);
    bone.quaternion.copy(hung).invert().multiply(swing).multiply(hung).multiply(rest);
  }

  /** After `face`: how far this step takes the chain along. */
  private along({ links, anchorInverse, facing, carried }: Chain): void {
    anchorQ.copy(links[0]!.hung).multiply(anchorInverse);
    swing.copy(facing).invert().premultiply(anchorQ);
    facing.copy(anchorQ);
    const turn = 2 * Math.acos(Math.min(1, Math.abs(swing.w)));
    carried.identity().slerp(swing, turn > 0 ? Math.max(CARRIED, 1 - LAG.turn / turn) : 1);
  }

  /** `swing` for a link under a cover, but calm. The bones above are not asked where they are: the links know. */
  private hang({ spec, links, anchor, forward, aside, along, facing, carried }: Chain, k: number, floorY: number): void {
    const link = links[k]!;
    const { head, still, way, pos, prev, length } = link;
    before.copy(head);
    const above = links[k - 1];
    if (above) head.copy(above.head).addScaledVector(above.way, above.length);
    else head.copy(link.bone.position).applyMatrix4(anchor.matrixWorld);
    still.copy(link.dir).applyQuaternion(swing.copy(link.hung).multiply(link.rest));
    target.copy(head).addScaledVector(still, length);
    if (link.placed) {
      delta.copy(head).sub(before);
      const step = delta.length();
      delta.multiplyScalar(step > 0 ? Math.max(CARRIED, 1 - LAG.move / step) : 1).add(before);
      pos.sub(before).applyQuaternion(carried).add(delta);
      prev.sub(before).applyQuaternion(carried).add(delta);
    } else {
      pos.copy(target);
      prev.copy(target);
      link.placed = true;
    }
    // From here on `delta` is its speed.
    delta.copy(pos).sub(prev).multiplyScalar(spec.damping).addScaledVector(target.sub(pos), spec.stiffness);
    delta.y -= spec.gravity * STEP * STEP;
    const give = spec.stiffness * length + Math.max(0, spec.gravity) * STEP * STEP;
    delta.x += (forward.z * aside + forward.x * along) * give;
    delta.z += (forward.z * along - forward.x * aside) * give;
    way.copy(pos).add(delta).sub(head).normalize();

    if (spec.keep) {
      const wrong = way.dot(forward) * -spec.keep.side - spec.keep.slack;
      if (wrong > 0) {
        way.addScaledVector(forward, wrong * EASE * spec.keep.side).normalize();
        delta.multiplyScalar(BRAKE);
      }
    }
    const angle = still.angleTo(way);
    if (angle > spec.maxAngle) {
      axis.crossVectors(still, way).normalize();
      way.copy(still).applyAxisAngle(axis, lerp(angle, spec.maxAngle, EASE));
      delta.multiplyScalar(BRAKE);
    }
    if (spec.wall && k === 0) {
      axis.copy(spec.wall).applyQuaternion(facing);
      const into = still.dot(axis) + CLEAR - way.dot(axis);
      if (into > 0) {
        way.addScaledVector(axis, into).normalize();
        delta.addScaledVector(axis, -Math.min(0, delta.dot(axis)));
      }
    }
    const low = (floorY - head.y) / length;
    if (way.y < low && low < 0.9) way.setY(low).normalize();
    pos.copy(head).addScaledVector(way, length);
    // The link does not stretch, so there is no speed along it.
    prev.copy(pos).sub(delta.addScaledVector(way, -delta.dot(way)));
  }

  /** Turns the bone of a link under a cover the way it points, and tells the next one what it hangs from. */
  private turn({ bone, rest, hung, still, way, roll }: Link, next: Link | undefined): void {
    swing.setFromUnitVectors(still, way);
    if (roll !== 0) swing.premultiply(rolled.setFromAxisAngle(way, roll));
    swing.multiply(hung).multiply(rest);
    bone.quaternion.copy(hung).invert().multiply(swing);
    next?.hung.copy(swing);
  }
}
