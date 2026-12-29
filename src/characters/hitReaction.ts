import { Euler, Quaternion, Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../core/math';
import { B } from './bones';
import { blendParams, LAYOUT, PARAMS } from './poseParams';
import type { PoseField } from './poseParams';
import type { Rig } from './rig';

/** What differs between fighters when struck. */
export interface Flinch {
  /** How far the hips drop under a light and a heavy blow, metres. */
  drop: readonly [number, number];
  /** The right hand holds a blade, which must go neither at the attacker nor through her. */
  blade: boolean;
  /** That blade is held square to the arm, so that neither wrist nor forearm twists. */
  square?: boolean;
  /** How closed a loose hand stays. */
  curl: number;
}

/** Push speeds, m/s, at and below which a hit reads as light, and at and above which as heavy. */
const LIGHT_SPEED = 1.5;
const HEAVY_SPEED = 3;

/**
 * The reaction to one hit, built from the push against the fighter's facing. The impact pose is shown
 * on the first tick; after a short follow-through it eases back to the stance.
 */
export class HitReaction {
  private readonly peak = new Float32Array(PARAMS);
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly chest = new Quaternion();
  private readonly spine = new Quaternion();
  private readonly point = new Vector3();
  private readonly held = new Vector3();
  private readonly along = new Vector3();
  private readonly reach: number;
  private heavy = 0;
  private leftStep = 0;

  constructor(private readonly rig: Rig, private readonly stance: Float32Array, private readonly flinch: Flinch) {
    const { restPos } = rig;
    this.reach = restPos[B.foreArmL].distanceTo(restPos[B.upperArmL]) + restPos[B.handL].distanceTo(restPos[B.foreArmL]);
    this.peak.set(stance);
  }

  private put(field: PoseField, x: number, y: number, z: number): void {
    const o = LAYOUT[field][0];
    this.peak[o] = x;
    this.peak[o + 1] = y;
    this.peak[o + 2] = z;
  }

  /** `vx, vz` is the push in the world; `variant` (+1 or -1) mirrors the twist and the stepping foot. */
  start(vx: number, vz: number, facing: number, variant: number): void {
    const speed = Math.hypot(vx, vz);
    const h = clamp01((speed - LIGHT_SPEED) / (HEAVY_SPEED - LIGHT_SPEED));
    // The push in the fighter's own space: nl toward its left, nf forward.
    const nf = speed > 0.01 ? (vx * Math.sin(facing) + vz * Math.cos(facing)) / speed : -1;
    const nl = speed > 0.01 ? (vx * Math.cos(facing) - vz * Math.sin(facing)) / speed : 0;
    this.heavy = h;
    this.leftStep = clamp01(0.5 + 0.5 * variant * (1 - Math.abs(nl)) + nl);
    this.peak.set(this.stance);
    this.body(nf, nl, h, variant);
    this.arm(1, nf, nl, h, variant);
    this.arm(-1, nf, nl, h, variant);
    this.feet(nf, nl, h);
  }

  private body(nf: number, nl: number, h: number, variant: number): void {
    const s = this.stance;
    const hipAt = LAYOUT.hip[0];
    const shove = lerp(0.13, 0.23, h);
    this.put('hip', s[hipAt] + nl * shove, s[hipAt + 1] - lerp(this.flinch.drop[0], this.flinch.drop[1], h), s[hipAt + 2] + nf * shove);

    const tilt = lerp(0.57, 0.85, h);
    const hipYaw = s[LAYOUT.hipRot[0] + 1] + variant * 0.14;
    const twist = variant * lerp(0.3, 0.55, h);
    // The lean is wanted in the fighter's space, but pitch and roll act in the turned frame.
    const lean = (field: PoseField, yaw: number, turn: number, share: number): void => {
      const left = nl * Math.cos(yaw) - nf * Math.sin(yaw);
      const forward = nl * Math.sin(yaw) + nf * Math.cos(yaw);
      this.put(field, tilt * share * forward, turn, -tilt * share * left);
    };
    lean('hipRot', hipYaw, hipYaw, 0.45);
    lean('spine', hipYaw + twist, twist, 0.55);
    const headYaw = s[LAYOUT.head[0] + 1] + variant * lerp(0.55, 0.75, h);
    // The head goes back whether the blow is to the face or the back, and lolls with a side blow.
    this.put('head', -lerp(0.45, 0.65, h), headYaw, -nl * 0.4);
  }

  /** `side` is +1 for the left arm and -1 for the right. */
  private arm(side: number, nf: number, nl: number, h: number, variant: number): void {
    const L = this.reach;
    const blade = side < 0 && this.flinch.blade;
    const out = lerp(0.5, 0.8, h) * L;
    let x: number;
    let y: number;
    let z: number;
    if (blade) {
      // Away along the push and out to her own side; no further out when the attacker stands there, unless it would lie in her.
      const near = Math.max(0, nl);
      x = -out * (1 - 0.5 * near) - (this.flinch.square ? near * 0.8 * L : 0);
      y = lerp(-0.55, -0.3, h) * L * (this.flinch.square ? 1 - 0.4 * near : 1);
      z = (nf - Math.max(0, nl)) * lerp(0.55, 0.4, h) * L;
    } else {
      // Loose arms trail behind the body as it is knocked away.
      x = side * out - nl * 0.3 * L;
      y = (lerp(-0.45, 0.05, h) + side * variant * 0.2) * L;
      z = -nf * lerp(0.55, 0.35, h) * L;
    }
    const shoulder = this.shoulder(side);
    this.put(side > 0 ? 'handL' : 'handR', shoulder.x + x, shoulder.y + y, shoulder.z + z);
    if (blade && this.flinch.square) {
      this.squared(x, y, z, nf, nl);
      return;
    }
    this.put(side > 0 ? 'elbowL' : 'elbowR', side, -0.5, -0.4);
    this.put(side > 0 ? 'fingerL' : 'fingerR', x / L, y / L, z / L);
    if (blade) {
      this.put('thumbR', -0.5 - 0.35 * Math.max(0, -nl) + 0.3 * Math.max(0, nl), -0.4, 0.75 * (nf - Math.max(0, nl)));
    } else {
      const curl = this.flinch.curl;
      this.put(side > 0 ? 'curlL' : 'curlR', curl, curl, curl);
    }
  }

  /**
   * The blade out to her side, or up when the attacker stands there, and square enough to the arm along `x, y, z` that
   * the wrist stays straight; the elbow half way round to the side the blade is not on, so that the forearm does not twist.
   */
  private squared(x: number, y: number, z: number, nf: number, nl: number): void {
    const near = Math.max(0, nl);
    const arm = this.along.set(x, y, z).normalize();
    const way = this.held.set(near - 1.2, near * 0.8, nf * 0.5 - near * 0.3);
    way.addScaledVector(arm, -way.dot(arm)).normalize().addScaledVector(arm, 0.45).normalize();
    this.put('thumbR', way.x, way.y, way.z);
    this.put('elbowR', -near - way.x, -0.4 - way.y, near - 1 - way.z);
    this.put('fingerR', 0, 0, 0);
  }

  /** Where a shoulder ends up with the hips and spine as written into the peak pose. */
  private shoulder(side: number): Vector3 {
    const p = this.peak;
    const hipRot = LAYOUT.hipRot[0];
    const spine = LAYOUT.spine[0];
    const hip = LAYOUT.hip[0];
    this.chest.setFromEuler(this.euler.set(p[hipRot], p[hipRot + 1], p[hipRot + 2]));
    this.chest.multiply(this.spine.setFromEuler(this.euler.set(p[spine], p[spine + 1], p[spine + 2])));
    const hips = this.rig.restPos[B.hips];
    this.point.copy(this.rig.restPos[side > 0 ? B.upperArmL : B.upperArmR]).sub(hips).applyQuaternion(this.chest).add(hips);
    this.point.x += p[hip];
    this.point.y += p[hip + 1];
    this.point.z += p[hip + 2];
    return this.point;
  }

  /** One foot is knocked off its place along the push; the other only gives a little. */
  private feet(nf: number, nl: number, h: number): void {
    const step = lerp(0.22, 0.4, h);
    const left = lerp(0.05, step, this.leftStep);
    const right = lerp(0.05, step, 1 - this.leftStep);
    const l = LAYOUT.footL[0];
    const r = LAYOUT.footR[0];
    const s = this.stance;
    this.put('footL', s[l] + nl * left, s[l + 1], s[l + 2] + nf * left);
    this.put('footR', s[r] + nl * right, s[r + 1], s[r + 2] + nf * right);
  }

  /** Writes the pose `tick` ticks after the blow. */
  write(tick: number, out: Float32Array): void {
    const top = lerp(3, 5, this.heavy);
    const end = lerp(19, 25, this.heavy);
    const back = clamp01((tick - top) / (end - top));
    const weight = tick < top ? 1 + 0.1 * Math.sin((Math.PI / 2) * (tick / top)) : 1.1 * (1 - smoothstep(back));
    blendParams(this.stance, this.peak, weight, out);
    // The knocked foot is picked up on its way home rather than dragged.
    const lift = Math.sin(Math.PI * back) * 0.09;
    out[LAYOUT.footL[0] + 1] += lift * this.leftStep;
    out[LAYOUT.footR[0] + 1] += lift * (1 - this.leftStep);
  }
}
