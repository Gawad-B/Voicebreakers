import { describe, expect, it } from 'vitest';
import type { FighterId, UltTier } from '../../src/core/types';
import { placeAt, poseT, shotAt, spanAt, timelineFor, type ShotSample } from '../../src/game/director/sample';

const VERSIONS: readonly [FighterId, UltTier][] = [['tamsin', 'full'], ['juno', 'full'], ['tamsin', 'weak'], ['juno', 'weak'], ['ibo', 'full'], ['ibo', 'weak'], ['quill', 'full'], ['quill', 'weak'], ['marlo', 'full'], ['marlo', 'weak'], ['nell', 'full'], ['nell', 'weak'], ['sable', 'full'], ['sable', 'weak']];
const covering = (spans: readonly { from: number; to: number }[], tick: number): number =>
  spans.filter((s) => s.from <= tick && tick < s.to).length;
const spot = () => ({ f: 0, r: 0, u: 0, yaw: 0 });

describe.each(VERSIONS)('%s %s cinematic', (id, tier) => {
  const line = timelineFor(id, tier);
  const ticks = Array.from({ length: line.duration }, (_, i) => i);

  it('has the sim length', () => {
    expect(line.duration).toBe(tier === 'full' ? 420 : 150);
  });

  it('has exactly one shot and one pose for each fighter on every tick', () => {
    for (const tick of ticks) {
      expect([tick, covering(line.shots, tick), covering(line.attacker, tick), covering(line.victim, tick)]).toEqual([tick, 1, 1, 1]);
    }
  });

  it('keeps pose time in 0..1', () => {
    for (const tick of ticks) {
      for (const spans of [line.attacker, line.victim]) {
        const t = poseT(spanAt(spans, tick), tick + 0.5);
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThanOrEqual(1);
      }
    }
  });

  it('has both back on their places for the last 20 ticks', () => {
    const a = spot();
    const d = spot();
    for (const tick of ticks.slice(-20)) {
      placeAt(line.attackerPath, tick, a);
      placeAt(line.victimPath, tick, d);
      expect([a.f, a.r, a.u, d.f, d.r, d.u]).toEqual([0, 0, 0, 6, 0, 0]);
    }
  });

  it('lands its impact 60 ticks before the end', () => {
    const impact = line.beats.filter((b) => b.sfx === 'ultBoom' && b.rate === undefined);
    expect(impact.map((b) => b.at)).toEqual([line.duration - 60]);
    expect(line.beats.every((b, i) => i === 0 || b.at >= line.beats[i - 1]!.at)).toBe(true);
  });

  it('never puts the camera inside a fighter or under the floor', () => {
    const shot: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0, roll: 0 };
    const who = spot();
    for (const tick of ticks) {
      shotAt(line.shots, tick, shot);
      expect(shot.eye[2]).toBeGreaterThanOrEqual(0.5);
      for (const path of [line.attackerPath, line.victimPath]) {
        placeAt(path, tick, who);
        const above = Math.max(0, who.u - shot.eye[2], shot.eye[2] - who.u - 1.8);
        expect(Math.hypot(shot.eye[0] - who.f, shot.eye[1] - who.r, above), `tick ${tick}`).toBeGreaterThan(0.8);
      }
    }
  });
});
