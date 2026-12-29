/** What each kind of effect is made of. */
import type { Vector3 } from 'three';
import type { FxKind } from '../../core/contracts';
import { Floor, Orient, Shape, type Particles, type Seed } from './particles';
import { SCRAP, type Piece, type Solids } from './solids';

export interface Burst {
  at: Vector3;
  /** Unit direction of the blow. */
  dx: number; dy: number; dz: number;
  scale: number;
  color: number;
}

export const FX_COLOR: Record<FxKind, number> = {
  spark: 0xffb030, impactLight: 0xffa83a, impactHeavy: 0xff6a1e, guard: 0x4cc4ff, perfect: 0xffd978,
  dust: 0xc8b4a8, steam: 0xf4f2f4, ring: 0xffd9a0, gears: 0xd9a43a, ember: 0xff7a22, slash: 0x6ff0e4,
  splash: 0xc0e4f8, chips: 0xbcaeb4, blast: 0xff6a18, slip: 0xa990ff, scraps: 0x5f9433,
  firework: 0xffb020,
};

/** The light each kind throws on what is around it, at scale 1. Kinds not named give none. */
export const FX_LIGHT: Partial<Record<FxKind, number>> = {
  spark: 0.4, impactLight: 1, impactHeavy: 2.5, guard: 1.2, perfect: 3, ring: 0.6, gears: 0.6, slash: 0.8, blast: 4, slip: 1, firework: 3,
};

/** The dark shape behind a heavy blow that the bright one stands out against. */
const SHADOW = 0x2a0c34;

const BASE: Seed = {
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0.3, size0: 0.2, size1: 0.2, thin: 1, rotation: 0, spin: 0,
  shape: Shape.burst, orient: Orient.screen, color: 0xffffff, glow: 0, alpha: 1, drag: 0, gravity: 0, delay: 0,
  floor: Floor.through,
};

/** A firework's ball at scale 1 is 3 m wide, and never more than 8 m. */
const FIREWORK_MOST = 8 / 3;
const FIREWORK_POINTS = 40;
const FIREWORK_DRAG = 5;
/** What brings a point to the radius of 1.5 m at scale 1 under that drag. */
const FIREWORK_SPEED = 1.5 * FIREWORK_DRAG;
/** Every point's turn round the ball from the one before, so that they stand evenly. */
const EVEN = 2.39996;

/** The colour most of the way to white. */
function pale(color: number): number {
  let out = 0;
  for (let shift = 16; shift >= 0; shift -= 8) {
    const part = (color >> shift) & 255;
    out |= Math.round(part + (255 - part) * 0.7) << shift;
  }
  return out;
}

const around = (spread: number): number => (Math.random() - 0.5) * 2 * spread;
const between = (a: number, b: number): number => a + Math.random() * (b - a);

export class Emitter {
  /** Half as many of everything that comes in numbers. */
  few = false;
  private readonly s: Seed = { ...BASE };
  private readonly piece: Piece = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1, flat: 0.5, life: 1, color: 0, metal: 0, shade: 1, drag: 0 };
  private readonly particles: Particles;
  private readonly gears: Solids;
  private readonly chips: Solids;

  constructor(particles: Particles, gears: Solids, chips: Solids) {
    this.particles = particles;
    this.gears = gears;
    this.chips = chips;
  }

  private many(count: number): number {
    return this.few ? Math.max(1, Math.round(count / 2)) : count;
  }

  private start(b: Burst, shape: number, color: number, life: number): Seed {
    const s = Object.assign(this.s, BASE);
    s.x = b.at.x;
    s.y = b.at.y;
    s.z = b.at.z;
    s.shape = shape;
    s.color = color;
    s.life = life;
    return s;
  }

  /** The star at the point of contact, pointed along the blow. It takes the reserved room. */
  private star(b: Burst, color: number, size: number, life: number, glow: number, shape: number = Shape.burst): void {
    const s = this.start(b, shape, color, life);
    s.orient = Orient.velocity;
    // Barely moves: the motion only says which way it points.
    s.vx = b.dx * 0.3;
    s.vy = b.dy * 0.3;
    s.vz = b.dz * 0.3;
    s.size0 = size * 0.65 * b.scale;
    s.size1 = size * b.scale;
    s.glow = glow;
    this.particles.spawn(s, true);
  }

  private shock(b: Burst, color: number, from: number, to: number, life: number, glow: number, orient: number, delay = 0): void {
    const s = this.start(b, Shape.shock, color, life);
    s.orient = orient;
    if (orient === Orient.ground) s.y = Math.max(s.y, 0.03);
    // Turned on the screen, its heavy side leads the blow.
    if (orient === Orient.velocity) {
      s.vx = b.dx * 0.3;
      s.vy = b.dy * 0.3;
      s.vz = b.dz * 0.3;
    }
    s.size0 = from * b.scale;
    s.size1 = to * b.scale;
    s.rotation = around(Math.PI);
    s.glow = glow;
    s.delay = delay;
    this.particles.spawn(s, delay === 0);
  }

  /** Sparks thrown along the blow, falling and skipping off the floor. `spread` 0 is a jet, 1 goes everywhere. */
  private sparks(b: Burst, color: number, count: number, speed: number, spread: number, life: number, gravity: number): void {
    for (let i = this.many(count); i > 0; i--) {
      const s = this.start(b, Shape.streak, color, life * between(0.55, 1));
      const v = between(0.45, 1) * speed * Math.sqrt(b.scale);
      s.orient = Orient.velocity;
      s.vx = (b.dx * (1 - spread) + around(spread)) * v;
      s.vy = (b.dy * (1 - spread) + around(spread)) * v + 1;
      s.vz = (b.dz * (1 - spread) + around(spread)) * v;
      s.size0 = between(0.1, 0.22) * b.scale;
      s.size1 = s.size0 * 0.55;
      s.thin = 0.17;
      s.drag = 4;
      s.gravity = gravity;
      s.floor = Floor.bounce;
      s.glow = 2.6;
      this.particles.spawn(s);
    }
  }

  private puffs(b: Burst, color: number, count: number, out: number, rise: number, size: number, life: number): void {
    const n = this.many(count);
    for (let i = 0; i < n; i++) {
      const s = this.start(b, Shape.puff, color, life * between(0.75, 1.15));
      const a = (i / n) * Math.PI * 2 + around(0.4);
      // Each one faces the way it is thrown: round in front, ragged behind.
      s.orient = Orient.velocity;
      s.x += Math.cos(a) * 0.12 * b.scale;
      s.z += Math.sin(a) * 0.12 * b.scale;
      s.vx = Math.cos(a) * out * between(0.55, 1) * b.scale;
      s.vz = Math.sin(a) * out * between(0.55, 1) * b.scale;
      s.vy = rise * between(0.4, 1) * b.scale;
      s.size0 = size * 0.45 * b.scale;
      s.size1 = size * between(0.75, 1.2) * b.scale;
      s.thin = 0.82;
      s.drag = 4;
      s.floor = Floor.rest;
      s.alpha = 0.94;
      s.delay = Math.random() * 0.04;
      this.particles.spawn(s);
    }
  }

  private embers(b: Burst, color: number, count: number, spread: number, speed: number, life: number, delay: number): void {
    for (let i = this.many(count); i > 0; i--) {
      const s = this.start(b, Shape.shard, color, life * between(0.55, 1.2));
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread * b.scale;
      s.x += Math.cos(a) * r;
      s.y += around(0.25) * b.scale;
      s.z += Math.sin(a) * r;
      s.vx = around(speed);
      s.vy = between(0.3, 1.6) * speed;
      s.vz = around(speed);
      s.size0 = between(0.035, 0.075) * b.scale;
      s.size1 = s.size0 * 0.45;
      s.thin = 0.75;
      s.rotation = around(Math.PI);
      s.spin = around(7);
      s.drag = 1.5;
      s.gravity = -0.8;
      s.glow = 3;
      s.floor = Floor.bounce;
      s.delay = delay + Math.random() * 0.12;
      this.particles.spawn(s);
    }
  }

  /** Small flat bits that fall fast: grit off a heavy blow or broken stone. */
  private grit(b: Burst, color: number, count: number, speed: number, life: number): void {
    for (let i = this.many(count); i > 0; i--) {
      const s = this.start(b, Shape.shard, color, life * between(0.65, 1));
      s.vx = b.dx * speed * 0.5 + around(speed);
      s.vy = between(0.2, 1) * speed;
      s.vz = b.dz * speed * 0.5 + around(speed);
      s.size0 = between(0.03, 0.065) * b.scale;
      s.size1 = s.size0;
      s.thin = 0.7;
      s.rotation = around(Math.PI);
      s.spin = around(18);
      s.gravity = 16;
      s.floor = Floor.bounce;
      this.particles.spawn(s);
    }
  }

  private throwSolids(b: Burst, into: Solids, count: number): void {
    const gears = into === this.gears;
    const p = this.piece;
    for (let i = this.many(count); i > 0; i--) {
      const out = gears ? 2 : 3;
      p.size = (gears ? between(0.07, 0.17) : between(0.065, 0.15)) * b.scale;
      p.flat = gears ? 0.15 : 0.45;
      p.x = b.at.x + around(0.1);
      p.y = Math.max(b.at.y, p.size * p.flat) + 0.05;
      p.z = b.at.z + around(0.1);
      p.vx = b.dx * out + around(2.4);
      p.vy = between(2.2, 4.8) + b.dy;
      p.vz = b.dz * out + around(2.4);
      p.life = gears ? between(1, 1.4) : between(1.6, 2);
      p.color = gears && i % 3 === 0 ? 0xc87941 : b.color;
      p.metal = gears ? 1 : 0;
      p.shade = 1;
      p.drag = 0;
      into.spawn(p);
    }
  }

  /** Flat leaves, paper or card: thrown out, stopped by the air and left to flutter down. They share the chips' mesh. */
  private scraps(b: Burst, count: number): void {
    const p = this.piece;
    const scale = Math.min(b.scale, 1.7);
    const speed = Math.sqrt(b.scale);
    for (let i = this.many(Math.round(count * b.scale)); i > 0; i--) {
      // About a hand's breadth across.
      p.size = between(0.07, 0.095) * scale;
      p.flat = 0.12;
      p.x = b.at.x + around(0.12);
      p.y = Math.max(b.at.y + around(0.15), 0.12);
      p.z = b.at.z + around(0.12);
      p.vx = (b.dx * 1.5 + around(3.6)) * speed;
      p.vy = (b.dy + between(0.5, 3.2)) * speed;
      p.vz = (b.dz * 1.5 + around(3.6)) * speed;
      p.life = between(1.3, 1.9);
      p.color = b.color;
      p.shade = between(0.7, 1.35);
      p.metal = SCRAP;
      p.drag = between(3.5, 5);
      this.chips.spawn(p);
    }
  }

  /** `width` is half of it, and the highest tongue stands about as high. */
  private crown(b: Burst, width: number, life: number): void {
    const s = this.start(b, Shape.crown, b.color, life);
    s.orient = Orient.standing;
    s.y = 0.012;
    s.size0 = width * 0.45 * b.scale;
    s.size1 = width * b.scale;
    // The shape in the shader is drawn for this proportion.
    s.thin = 0.55;
    s.alpha = 0.95;
    this.particles.spawn(s, true);
  }

  private drops(b: Burst, count: number): void {
    const n = this.many(count);
    for (let i = 0; i < n; i++) {
      const s = this.start(b, Shape.drop, b.color, between(0.35, 0.6));
      const a = (i / n) * Math.PI * 2 + around(0.3);
      const out = between(0.6, 2.1) * Math.sqrt(b.scale);
      s.orient = Orient.velocity;
      // Off the tips of the tongues.
      s.x += Math.cos(a) * 0.3 * b.scale;
      s.z += Math.sin(a) * 0.3 * b.scale;
      s.y = 0.24 * b.scale;
      s.vx = Math.cos(a) * out + b.dx * 0.9;
      s.vz = Math.sin(a) * out + b.dz * 0.9;
      s.vy = between(0.6, 2.2) * Math.sqrt(b.scale);
      s.size0 = between(0.028, 0.045) * b.scale;
      s.size1 = s.size0 * 0.8;
      s.thin = 0.8;
      s.gravity = 14;
      s.floor = Floor.die;
      s.delay = 0.04 + Math.random() * 0.06;
      this.particles.spawn(s);
    }
  }

  /** Tongues of fire racing out over the floor. */
  private flames(b: Burst, count: number, speed: number): void {
    const n = this.many(count);
    for (let i = 0; i < n; i++) {
      const s = this.start(b, Shape.flame, i % 3 === 0 ? 0xffb43a : b.color, between(0.24, 0.4));
      const a = (i / n) * Math.PI * 2 + around(0.18);
      const v = speed * between(0.55, 1) * b.scale;
      s.orient = Orient.standing;
      s.y = 0.012;
      s.x += Math.cos(a) * 0.3 * b.scale;
      s.z += Math.sin(a) * 0.3 * b.scale;
      s.vx = Math.cos(a) * v;
      s.vz = Math.sin(a) * v;
      s.size0 = between(0.22, 0.36) * b.scale;
      s.size1 = s.size0 * 0.85;
      s.thin = between(1.1, 1.7);
      s.drag = 7;
      s.glow = 1.7;
      this.particles.spawn(s);
    }
  }

  /** Upright slivers of light that part to the sides and close again, like a page turned. */
  private slivers(b: Burst, count: number): void {
    const n = this.many(count);
    for (let i = 0; i < n; i++) {
      const s = this.start(b, Shape.sliver, b.color, between(0.2, 0.3));
      // From the middle outwards, one side then the other.
      const side = i % 2 === 0 ? 1 : -1;
      const rank = Math.ceil(i / 2) / Math.max(1, Math.ceil((n - 1) / 2));
      s.orient = Orient.page;
      s.rotation = side * (0.12 + 0.6 * rank) * b.scale;
      s.size0 = (1 - 0.4 * rank) * b.scale;
      s.size1 = s.size0 * 1.1;
      // Never through the floor.
      s.y = Math.max(s.y, s.size1 * 0.95);
      s.thin = i === 0 ? 0.085 : 0.055;
      s.glow = 1.7;
      s.delay = rank * 0.04;
      this.particles.spawn(s, i === 0);
    }
  }

  private plate(b: Burst, color: number, size: number, tall: number, life: number, forward: number): void {
    const s = this.start(b, Shape.plate, color, life);
    s.orient = Orient.velocity;
    // Stands across the blow: thin along it, tall beside it.
    s.x += b.dx * forward * b.scale;
    s.y += b.dy * forward * b.scale;
    s.z += b.dz * forward * b.scale;
    s.vx = b.dx * 0.4;
    s.vy = b.dy * 0.4;
    s.vz = b.dz * 0.4;
    s.size0 = size * 0.6 * b.scale;
    s.size1 = size * b.scale;
    s.thin = tall;
    s.glow = 2.4;
    this.particles.spawn(s, true);
  }

  private crescent(b: Burst): void {
    const s = this.start(b, Shape.crescent, b.color, 0.17);
    s.orient = Orient.velocity;
    s.vx = b.dx * 1.4;
    s.vy = b.dy * 1.4;
    s.vz = b.dz * 1.4;
    s.size0 = 0.5 * b.scale;
    s.size1 = 0.85 * b.scale;
    s.glow = 2.2;
    this.particles.spawn(s, true);
  }

  /** A flash, then points that part evenly in a ball, stop, hang and sink, going out one by one. */
  private firework(b: Burst): void {
    b.scale = Math.min(b.scale, FIREWORK_MOST);
    const light = pale(b.color);
    this.star(b, light, 0.9, 0.12, 3);
    const n = this.many(FIREWORK_POINTS);
    const turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      // One in four stays inside, pale: the heart of the flower.
      const inner = i % 4 === 3;
      const s = this.start(b, Shape.streak, inner ? light : b.color, between(0.85, 1.7));
      const up = 1 - (2 * (i + 0.5)) / n;
      const out = Math.sqrt(1 - up * up);
      const a = turn + i * EVEN;
      const v = FIREWORK_SPEED * b.scale * (inner ? 0.5 : 1);
      s.orient = Orient.velocity;
      s.vx = Math.cos(a) * out * v;
      s.vy = up * v;
      s.vz = Math.sin(a) * out * v;
      s.size0 = 0.26 * b.scale ** 0.8;
      s.size1 = s.size0 * 0.8;
      s.thin = 0.3;
      s.drag = FIREWORK_DRAG;
      s.gravity = 3.5;
      s.glow = 2.8;
      s.floor = Floor.die;
      this.particles.spawn(s);
    }
  }

  burst(kind: FxKind, b: Burst): void {
    switch (kind) {
      case 'spark':
        this.star(b, b.color, 0.22, 0.08, 3);
        this.sparks(b, b.color, 12, 10, 0.6, 0.38, 20);
        break;
      case 'impactLight':
        this.star(b, b.color, 0.62, 0.11, 2.8);
        this.shock(b, b.color, 0.2, 0.55, 0.12, 1.3, Orient.velocity);
        this.sparks(b, b.color, 8, 10, 0.5, 0.23, 14);
        break;
      case 'impactHeavy':
        this.star(b, SHADOW, 1.1, 0.15, 0, Shape.shadow);
        this.star(b, b.color, 0.78, 0.1, 3);
        this.shock(b, b.color, 0.3, 1.2, 0.18, 1.8, Orient.velocity);
        this.sparks(b, 0xffc24a, 16, 17, 0.62, 0.38, 18);
        this.grit(b, SHADOW, 12, 4.5, 0.38);
        break;
      case 'guard':
        this.plate(b, b.color, 0.4, 1.55, 0.2, -0.05);
        this.plate(b, b.color, 0.24, 1.5, 0.15, -0.28);
        this.star(b, b.color, 0.26, 0.08, 2.6);
        this.sparks(b, b.color, 7, 7, 0.85, 0.24, 12);
        break;
      case 'perfect':
        this.star(b, b.color, 0.85, 0.1, 3);
        this.shock(b, b.color, 0.3, 1.45, 0.3, 2, Orient.screen);
        this.shock(b, 0x54e8dc, 0.15, 0.95, 0.22, 1.8, Orient.velocity);
        this.sparks(b, b.color, 14, 9, 1, 0.3, 3);
        this.embers(b, b.color, 10, 0.5, 1.4, 0.45, 0);
        break;
      case 'dust':
        this.puffs(b, b.color, 8, 3.4, 0.7, 0.38, 0.58);
        // A cloud given its own colour is turned earth and no broken stone: dark grit would only speck it.
        if (b.color === FX_COLOR.dust) this.grit(b, 0x6e5e62, 5, 2.2, 0.4);
        break;
      case 'steam':
        this.puffs(b, b.color, 8, 1.1, 2.5, 0.42, 0.68);
        break;
      case 'ring':
        this.shock(b, b.color, 0.4, 2.5, 0.38, 2, Orient.ground);
        this.shock(b, b.color, 0.25, 1.6, 0.3, 1.4, Orient.ground, 0.05);
        break;
      case 'gears':
        this.star(b, 0xffd27a, 0.34, 0.08, 2.6);
        this.throwSolids(b, this.gears, 6);
        break;
      case 'ember':
        this.embers(b, b.color, 14, 0.4, 1.2, 0.9, 0);
        break;
      case 'slash':
        this.crescent(b);
        this.sparks(b, b.color, 5, 8, 0.35, 0.24, 8);
        break;
      case 'splash':
        this.shock(b, 0xcfe8f4, 0.15, 0.9, 0.36, 0, Orient.ground);
        this.shock(b, 0xcfe8f4, 0.1, 0.6, 0.45, 0, Orient.ground, 0.1);
        // No higher than a knee at scale 1.
        this.crown(b, 0.52, 0.44);
        this.drops(b, 12);
        break;
      case 'chips':
        this.throwSolids(b, this.chips, 9);
        this.grit(b, 0x5c5260, 8, 3.5, 0.5);
        this.puffs(b, 0xa2949c, 4, 1.6, 0.7, 0.28, 0.55);
        break;
      case 'blast': {
        const floor = b.at.y;
        b.at.y = Math.max(floor, 0.9);
        this.star(b, 0xffa02a, 0.95, 0.1, 2.6);
        this.shock(b, 0xffc060, 0.3, 1.6, 0.18, 1.5, Orient.screen);
        b.at.y = 0.06;
        this.shock(b, b.color, 0.8, 4.2, 0.34, 2, Orient.ground);
        this.flames(b, 22, 27);
        this.puffs(b, 0xd8ccd0, 14, 13, 0.9, 0.55, 0.66);
        b.at.y = 0.3;
        this.embers(b, b.color, 24, 3, 1.3, 0.8, 0.1);
        b.at.y = floor;
        break;
      }
      case 'slip':
        this.slivers(b, 9);
        break;
      case 'scraps':
        this.scraps(b, 9);
        break;
      case 'firework':
        this.firework(b);
        break;
    }
  }
}
