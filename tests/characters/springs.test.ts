import { Bone, Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Springs } from '../../src/characters/springs';
import type { ChainSpec, Link } from '../../src/characters/springs';

const DOWN = new Vector3(0, -1, 0);

/** Chains of three 10 cm links that hang straight down from one still body, one for each spec. */
function hanging(...specs: Partial<ChainSpec>[]) {
  const body = new Object3D();
  body.position.y = 1.5;
  const bones: Bone[] = [];
  const chains = specs.map((spec, c): ChainSpec => {
    const own = [0, 1, 2].map((k) => {
      const bone = new Bone();
      bone.position.set(k ? 0 : c * 0.2, k ? -0.1 : 0, 0);
      (k ? bones[bones.length - 1]! : body).add(bone);
      return bones.push(bone) - 1;
    });
    return { bones: own, end: new Vector3(c * 0.2, 1.2, 0), stiffness: 0.09, damping: 0.87, gravity: 5, maxAngle: 1, ...spec };
  });
  body.updateMatrixWorld(true);
  const springs = new Springs(chains, bones);
  return {
    body, bones,
    /** Runs `seconds` and returns the furthest each chain's last link leaned from hanging, radians. */
    run(seconds: number): number[] {
      const most = chains.map(() => 0);
      for (let i = 0; i < seconds * 60; i++) {
        springs.update(1 / 60, 0);
        body.updateMatrixWorld(true);
        chains.forEach((chain, c) => {
          const turned = bones[chain.bones[2]!]!.getWorldQuaternion(new Quaternion());
          most[c] = Math.max(most[c]!, DOWN.clone().applyQuaternion(turned).angleTo(DOWN));
        });
      }
      return most;
    },
  };
}
const degrees = (radians: number): number => (radians * 180) / Math.PI;
const shape = (bones: Bone[]): number[] => bones.flatMap((b) => b.quaternion.toArray());

describe('cloth that is kept off what moves under it', () => {
  /** Lifts both links out forward, whatever they do. */
  const lifted = { beside: 3, attach: () => {}, follow: () => {}, lift: (...links: Link[]) => links.forEach(({ way }) => way.set(0, 0, 1)) };

  it('lies where its cover puts it, on both chains, further than they would swing', () => {
    const { bones, run } = hanging({ cover: lifted, maxAngle: 0.1 }, { maxAngle: 0.1 });
    run(0.5);
    for (const tip of [bones[2]!, bones[5]!]) {
      const way = DOWN.clone().applyQuaternion(tip.getWorldQuaternion(new Quaternion()));
      expect(way.z).toBeGreaterThan(0.999);
    }
  });

  it('hangs as before once the cover lets go, with no speed left over from the lift', () => {
    const held = { on: true };
    const cover = { ...lifted, lift: (...links: Link[]) => (held.on ? lifted.lift(...links) : undefined) };
    const { bones, run } = hanging({ cover }, {});
    run(1);
    held.on = false;
    for (let tick = 0; tick < 60; tick++) {
      run(1 / 60);
      for (const top of [bones[0]!, bones[3]!]) expect(degrees(top.quaternion.angleTo(new Quaternion()))).toBeLessThan(4);
    }
  });

  it('never leans into its wall, however what it hangs from is tilted', () => {
    const wall = new Vector3(0, 0, 1);
    const { body, bones, run } = hanging({ cover: { ...lifted, lift: () => {} }, wall }, {});
    let freest = 0;
    for (const tilt of [-0.2, -0.5, -0.8, -0.4, 0.3]) {
      body.rotation.x = tilt;
      body.updateMatrixWorld(true);
      for (let tick = 0; tick < 30; tick++) {
        run(1 / 60);
        const [walled, free] = [bones[0]!, bones[3]!].map((top) => DOWN.clone().applyQuaternion(top.quaternion).dot(wall)) as [number, number];
        expect(walled).toBeGreaterThan(-1e-6);
        freest = Math.min(freest, free);
      }
    }
    expect(freest).toBeLessThan(-0.1);
  });

  it('leaves a chain that has no part in it as it was', () => {
    const [plain, covered] = [hanging({}, {}, {}), hanging({ cover: lifted }, {}, {})];
    for (const one of [plain, covered]) one.run(3);
    expect(shape(covered.bones.slice(6))).toEqual(shape(plain.bones.slice(6)));
  });
});

describe('the breeze on hair and cloth', () => {
  it('stirs a soft chain by a few degrees at the tip, a stiff one less', () => {
    // Each alone, so that all of them are pushed by the same waves.
    const [soft, slack, stiff] = [{}, { stiffness: 0.03, gravity: 16 }, { stiffness: 0.3 }].map((spec) => hanging(spec).run(30)[0]!);
    for (const most of [soft!, slack!]) {
      expect(degrees(most)).toBeGreaterThan(2);
      expect(degrees(most)).toBeLessThan(6);
    }
    expect(degrees(stiff!)).toBeGreaterThan(0.2);
    expect(stiff!).toBeLessThan(soft! * 0.6);
  });

  it('leaves a chain of stiffness 0 alone', () => {
    expect(hanging({ stiffness: 0, gravity: 0 }).run(10)[0]).toBeLessThan(1e-6);
  });

  it('does not push two chains alike', () => {
    const { bones, run } = hanging({}, {});
    let most = 0;
    for (let i = 0; i < 100; i++) {
      run(0.1);
      most = Math.max(most, bones[2]!.quaternion.angleTo(bones[5]!.quaternion));
    }
    expect(degrees(most)).toBeGreaterThan(0.5);
  });

  it('is the same every time', () => {
    const [a, b] = [hanging({}, {}), hanging({}, {})];
    a.run(7);
    b.run(7);
    expect(shape(a.bones)).toEqual(shape(b.bones));
  });
});
