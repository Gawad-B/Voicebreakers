import { LinearInterpolant, Quaternion, QuaternionLinearInterpolant, Vector3 } from 'three';
import type { Interpolant } from 'three';
import { clamp } from '../core/math';
import { B, PARENT, RIG_BONES, SOURCE_NAMES } from './bones';
import type { MotionLibrary } from './motion';
import type { Rig } from './rig';
import type { PoseBuffer } from './solver';

interface Track { bone: number; interpolant: Interpolant; value: Float32Array }
interface Clip { duration: number; rotations: Track[]; hips: Track | null; turnsHips: boolean }

/** Plays library clips on the rig: rotations are kept, hip motion is scaled to leg length. */
export class ClipSampler {
  private readonly clips = new Map<string, Clip>();
  private readonly offset = new Vector3();
  private readonly q = new Quaternion();

  private readonly restLocal = new Float32Array(RIG_BONES * 4);

  constructor(private readonly rig: Rig, private readonly lib: MotionLibrary, names: Iterable<string>) {
    rig.restQuat.forEach((rest, i) => {
      const parent = PARENT[i];
      this.q.copy(rest);
      if (parent >= 0) this.q.premultiply(rig.restQuat[parent].clone().invert());
      this.q.toArray(this.restLocal, i * 4);
    });
    for (const name of names) this.clips.set(name, this.prepare(name));
  }

  private prepare(name: string): Clip {
    const source = this.lib.clips.get(name);
    if (!source) throw new Error(`Motion library has no clip ${name}`);
    const rotations: Track[] = [];
    let hips: Track | null = null;
    for (const track of source.tracks) {
      const dot = track.name.lastIndexOf('.');
      const bone = SOURCE_NAMES.indexOf(track.name.slice(0, dot));
      const property = track.name.slice(dot + 1);
      if (bone < 0) continue;
      if (property === 'quaternion') {
        const value = new Float32Array(4);
        rotations.push({ bone, value, interpolant: new QuaternionLinearInterpolant(track.times, track.values, 4, value) });
      } else if (property === 'position' && bone === B.hips) {
        const value = new Float32Array(3);
        hips = { bone, value, interpolant: new LinearInterpolant(track.times, track.values, 3, value) };
      }
    }
    return { duration: source.duration, rotations, hips, turnsHips: rotations.some((r) => r.bone === B.hips) };
  }

  duration(name: string): number { return this.clips.get(name)?.duration ?? 0; }

  /** Writes the clip at `seconds` into `pose`. Bones the clip does not move keep their rest rotation. */
  sample(name: string, seconds: number, loop: boolean, pose: PoseBuffer): void {
    const clip = this.clips.get(name);
    if (!clip) return;
    const t = loop ? ((seconds % clip.duration) + clip.duration) % clip.duration : clamp(seconds, 0, clip.duration);
    pose.q.set(this.restLocal);
    for (const track of clip.rotations) {
      track.interpolant.evaluate(t);
      pose.q.set(track.value, track.bone * 4);
    }
    // Hips hang from the fighter root here, but from a turned node in the library.
    if (clip.turnsHips) this.q.fromArray(pose.q, 0).premultiply(this.lib.rootQuat).toArray(pose.q, 0);
    pose.hips.copy(this.rig.restPos[B.hips]);
    if (clip.hips) {
      clip.hips.interpolant.evaluate(t);
      this.offset.fromArray(clip.hips.value).applyQuaternion(this.lib.rootQuat).sub(this.lib.restPos[B.hips]);
      pose.hips.addScaledVector(this.offset, this.rig.legScale);
    }
  }
}
