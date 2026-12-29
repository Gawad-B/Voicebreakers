/** Where the eyes of a whole fighter go, from the action they are in and the camera they are drawn by. */
import { Mesh, Object3D, PerspectiveCamera, Quaternion, Texture, Vector3 } from 'three';
import type { ShaderMaterial, Vector2 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStyledAnimator } from '../../src/characters/animator';
import { ATLAS_COLUMNS, ATLAS_ROWS, faceCellOf } from '../../src/characters/faceTexture';
import { assembleFighter, rigOf } from '../../src/characters/model';
import type { FighterDesign } from '../../src/characters/model';
import { B } from '../../src/characters/bones';
import type { FighterStyle } from '../../src/characters/style';
import type { CinematicPose, FighterModel } from '../../src/core/contracts';
import type { FighterAction, FighterId } from '../../src/core/types';
import type { SimFighter } from '../../src/sim/state';
import { fight } from '../sim/helpers';
import { FIGHTING, fighterBody } from './fighterBody';

vi.mock('../../src/characters/faceTexture', async (actual) => ({
  ...await actual<typeof import('../../src/characters/faceTexture')>(), drawFaceAtlas: () => new Texture(),
}));

beforeEach(() => {
  let n = 5;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    n = (n * 48271) % 2147483647;
    return n / 2147483647;
  });
});
afterEach(() => vi.restoreAllMocks());

function whole(id: FighterId, style: FighterStyle, design: FighterDesign) {
  const { lib } = fighterBody(style, design);
  const model: FighterModel = assembleFighter(design, lib);
  const animator = createStyledAnimator(model, lib, style);
  const face = model.bones.head.children.find((o): o is Mesh => o instanceof Mesh && 'uCell' in (o.material as ShaderMaterial).uniforms)!;
  const cell = (face.material as ShaderMaterial).uniforms['uCell']!.value as Vector2;
  const camera = new PerspectiveCamera();
  const at = { ...fight({ fighters: [id, 'juno'] }, 4).fighters[0] as SimFighter, x: 0, y: 0, z: 0, facing: 0 };
  return {
    model, face, camera,
    /** Poses, draws and runs the face on by a tick, and says where its eyes are. */
    tick(action: FighterAction, tick: number, held = false): number {
      const now = { ...at, action, move: action === 'attack' ? 'light1' as const : null, actionTick: tick };
      animator.update({ ...now, actionTick: held ? tick : tick - 1 }, now, 1, 1 / 60);
      model.root.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      face.onBeforeRender(null!, null!, camera, null!, null!, null!);
      model.updateSprings(1 / 60);
      const shown = Math.round(cell.x * ATLAS_COLUMNS) + Math.round((1 - cell.y) * ATLAS_ROWS - 1) * ATLAS_COLUMNS;
      for (const look of [-1, 1] as const) if ([0, 1].some((e) => faceCellOf(e, false, look) === shown)) return look;
      return 0;
    },
    cine: (name: CinematicPose | null) => animator.setCinematicPose(name, 0.5),
  };
}

const made = new Map<FighterId, ReturnType<typeof whole>>();
const juno = FIGHTING.find(([id]) => id === 'juno')!;

describe.each(FIGHTING)('%s waiting', (id, style, design) => {
  it('glances at the camera and nowhere else', () => {
    const one = whole(id, style, design);
    made.set(id, one);
    const { face, camera } = one;
    one.tick('idle', 60);
    const uv = face.geometry.getAttribute('uv');
    const place = face.geometry.getAttribute('position');
    // The two ends of the picture, as they lie on the face.
    const [left, right] = [0, 1].map((end) => {
      let best = 0;
      for (let i = 1; i < uv.count; i++) if (Math.abs(uv.getX(i) - end) + Math.abs(uv.getY(i) - 0.5) < Math.abs(uv.getX(best) - end) + Math.abs(uv.getY(best) - 0.5)) best = i;
      return new Vector3().fromBufferAttribute(place, best);
    }) as [Vector3, Vector3];
    const head = new Vector3().setFromMatrixPosition(face.matrixWorld);
    const front = new Quaternion().setFromRotationMatrix(face.matrixWorld).multiply(rigOf(one.model).rig.restQuat[B.head]!.clone().invert());
    for (const side of [-1, 1]) {
      camera.position.copy(new Vector3(side * 2.5, 0.2, 2).applyQuaternion(front)).add(head);
      const looks = new Set<number>();
      for (let t = 0; t < 1500; t++) {
        const look = one.tick('idle', 61 + t);
        looks.add(look);
        if (look === 0) continue;
        const toward = face.localToWorld(right.clone()).sub(face.localToWorld(left.clone())).multiplyScalar(look);
        expect(toward.dot(camera.position.clone().sub(head))).toBeGreaterThan(0);
      }
      expect(looks.size).toBe(2);
    }
  });
});

describe('the eyes of one who does something', () => {
  it('rest on the other', () => {
    const one = made.get('juno') ?? whole(...juno);
    one.camera.position.set(3, 1.5, 2);
    const seen = (tick: (t: number) => number): Set<number> => {
      const looks = new Set<number>();
      for (let t = 0; t < 900; t++) looks.add(tick(t));
      return looks;
    };
    for (const action of ['guard', 'attack', 'grab', 'throwing', 'intro', 'win', 'ultPose', 'run', 'perfectGuard'] as const) {
      expect([...seen((t) => one.tick(action, t % 30))], action).toEqual([0]);
    }
    expect([...seen(() => one.tick('idle', 20, true))], 'while the fight stands still').toEqual([0]);
    for (const pose of ['charge', 'finish', 'sign'] as const) {
      one.cine(pose);
      expect([...seen((t) => one.tick('idle', t))], pose).toEqual([0]);
    }
    one.cine(null);
    expect([...seen((t) => one.tick('idle', t))].length).toBe(2);
  });
});

it('sees the camera wherever it hangs', () => {
  // A camera inside something else is where that puts it.
  const one = made.get('juno') ?? whole(...juno);
  const arm = new Object3D();
  arm.position.set(3, 1.5, 2);
  arm.add(one.camera);
  one.camera.position.set(0, 0, 0);
  arm.updateMatrixWorld(true);
  const looks = new Set<number>();
  for (let t = 0; t < 900; t++) looks.add(one.tick('idle', 60 + t));
  expect([...looks].sort()).toEqual([0, 1]);
});
