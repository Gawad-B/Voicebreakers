import { Bone, Group, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { createContacts } from '../../src/game/contacts';
import { fakeCast } from './fakeCast';

function setUp() {
  const actor = (x: number) => {
    const root = new Group();
    root.position.x = x;
    const bone = (y: number): Bone => {
      const b = new Bone();
      b.position.y = y;
      root.add(b);
      return b;
    };
    return { model: { root, bones: { footL: bone(0.08), footR: bone(-0.02), hips: bone(0.9) } } };
  };
  const pendulum = new Group();
  pendulum.visible = false;
  const actors = { tamsin: { ...actor(-1), props: { objects: [pendulum] } }, juno: actor(1) };
  const places = Array.from({ length: 8 }, () => new Vector4(9, 9, 9, 9));
  const casters = Array.from({ length: 5 }, () => new Vector4(9, 9, 9, 9));
  return { actors, pendulum, places, casters, update: createContacts(fakeCast(actors), places, casters) };
}

const radii = (places: readonly Vector4[]): number[] => places.map((p) => p.w);

describe('contacts', () => {
  it('take four at once: two on the court and two on their way out', () => {
    const actors = Object.fromEntries(['a', 'b', 'c', 'd'].map((id) => [id, { model: { root: new Group(), bones: { footL: new Bone(), footR: new Bone(), hips: new Bone() } } }]));
    const casters = Array.from({ length: 5 }, () => new Vector4());
    createContacts(fakeCast(actors), Array.from({ length: 8 }, () => new Vector4()), casters)();
    expect(casters.map((c) => c.w)).toEqual([2, 2, 2, 2, 0]);
  });

  /** Bodies with their feet this high, in this order, and how many places on the floor each of them takes. */
  function taken(...heights: number[]): number[] {
    const actors = Object.fromEntries(heights.map((y, i) => {
      const root = new Group();
      const bone = (up: number): Bone => {
        const b = new Bone();
        b.position.set(i * 10, y + up, 0);
        root.add(b);
        return b;
      };
      return [`f${i}`, { model: { root, bones: { footL: bone(0.08), footR: bone(0.1), hips: bone(0.9) } } }];
    }));
    const places = Array.from({ length: 8 }, () => new Vector4());
    createContacts(fakeCast(actors), places, Array.from({ length: 5 }, () => new Vector4()))();
    const used = places.filter((p) => p.w > 0);
    return heights.map((_, i) => used.filter((p) => p.x === i * 10).length);
  }

  it('go to whoever is near the floor when there are more than two, and none to those high above it', () => {
    // One drops in where another leaps out, and the foe, who comes last, has theirs whole.
    expect(taken(2.4, 0, 2, 0)).toEqual([0, 3, 0, 3]);
    expect(taken(2.4, 1.5, 0)).toEqual([0, 0, 3]);
    // The one leaving is still on the floor.
    expect(taken(2.4, 0, 0)).toEqual([0, 3, 3]);
  });

  it('are kept by both of two however high they are: they darken the wall beside them', () => {
    expect(taken(2.4, 0)).toEqual([3, 3]);
  });

  it('are both feet and the hips of each visible fighter, read from the bones', () => {
    const { places, update } = setUp();
    update();
    expect(radii(places)).toEqual([0.26, 0.26, 0.5, 0.26, 0.26, 0.5, 0, 0]);
    expect(places[0]!.toArray()).toEqual([-1, 0.08, 0, 0.26]);
    // Never under the floor.
    expect(places[1]!.y).toBe(0);
    expect(places[5]!.toArray()).toEqual([1, 0.9, 0, 0.5]);
  });

  it('leave out a hidden fighter and take in the thrown blade', () => {
    const { actors, pendulum, places, update } = setUp();
    actors.juno.model.root.visible = false;
    pendulum.visible = true;
    pendulum.position.set(2, 1.2, 3);
    update();
    expect(radii(places)).toEqual([0.26, 0.26, 0.5, 0.3, 0, 0, 0, 0]);
    expect(places[3]!.toArray()).toEqual([2, 1.2, 3, 0.3]);
  });

  it('tell what casts a shadow: each visible fighter around the hips, and the thrown blade', () => {
    const { actors, pendulum, casters, update } = setUp();
    update();
    expect(casters.map((c) => c.toArray())).toEqual([[-1, 0.9, 0, 2], [1, 0.9, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    actors.tamsin.model.root.visible = false;
    pendulum.visible = true;
    pendulum.position.set(2, 1.2, 3);
    update();
    expect(casters.map((c) => c.w)).toEqual([2, 0.8, 0, 0, 0]);
    expect(casters[1]!.toArray()).toEqual([2, 1.2, 3, 0.8]);
  });

  it('with five props out, give the casters to the three nearest the middle between the fighters', () => {
    const { actors, casters } = setUp();
    const places = [[0, 6], [0, 3], [0, -9], [0, 4], [0, 8]];
    const props = places.map(([x, z]) => {
      const prop = new Group();
      prop.position.set(x!, 1, z!);
      return prop;
    });
    Object.assign(actors.juno, { props: { objects: props } });
    const cast = fakeCast(actors);
    const spots = Array.from({ length: 8 }, () => new Vector4());
    createContacts(cast, spots, casters)();
    expect(casters.map((c) => c.w)).toEqual([2, 2, 0.8, 0.8, 0.8]);
    expect(casters.slice(2).map((c) => c.z)).toEqual([3, 4, 6]);
    // The floor has room for two beside the six of the bodies: the nearest two.
    expect(spots.slice(6).map((c) => c.z)).toEqual([3, 4]);
  });

  it('spend no caster on a prop whose ball lies within a fighter\'s own', () => {
    const { actors, pendulum, places, casters, update } = setUp();
    pendulum.visible = true;
    pendulum.position.set(-1, 1.5, 0.5);
    update();
    expect(casters.map((c) => c.w)).toEqual([2, 2, 0, 0, 0]);
    // It is still close to the floor beneath it.
    expect(places[6]!.toArray()).toEqual([-1, 1.5, 0.5, 0.3]);
    pendulum.position.set(-1, 1.5, 1.2);
    update();
    expect(casters.map((c) => c.w)).toEqual([2, 2, 0.8, 0, 0]);
    expect(actors.tamsin.props.objects).toHaveLength(1);
  });

  it('leave out a prop that stands still in the picture, and one that is not shown', () => {
    const { pendulum, places, casters, update } = setUp();
    pendulum.position.set(5, 1, 0);
    pendulum.visible = true;
    pendulum.userData['still'] = true;
    update();
    expect([casters[2]!.w, places[6]!.w]).toEqual([0, 0]);
    pendulum.userData['still'] = false;
    pendulum.visible = false;
    update();
    expect([casters[2]!.w, places[6]!.w]).toEqual([0, 0]);
  });
});
