/**
 * Programs handed to the driver ahead of their first drawing. It builds them while the page goes on. A drawing that
 * needs one waits for it instead, and with one drawing after the other so does everything behind it.
 */
import { Line, Mesh, Points, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';
import { eachCut } from './arena/reveal';

/** three.js leaves these out of its types: a program, and what it keeps of a material. */
interface Built { isReady(): boolean; getUniforms(): unknown }
interface Kept { programs?: ReadonlyMap<string, Built> }

export interface Programs {
  /** Whether the driver can say that a program is ready. Without its word there is nothing to wait for, and all is built as it is drawn. */
  readonly ahead: boolean;
  /**
   * Has the programs built that these are drawn with: `all` there are, or only those of what shows on them now while no
   * mood circle is on its way. The driver holds `most` at once that are not ready, asked for anew each time, and gets
   * more after each `pause`. What was asked for last goes first, and waits for nothing but its own. Ends early when `on`
   * says so, or the graphics go.
   */
  build(things: readonly Object3D[], all: boolean, most: () => number, pause: () => Promise<void>, on?: () => boolean): Promise<void>;
}

type Drawn = Mesh | Points | Line;
const isDrawn = (o: Object3D): o is Drawn => o instanceof Mesh || o instanceof Points || o instanceof Line;

/** `thing` itself counts as shown. */
function collect(thing: Object3D, all: boolean, into: Drawn[]): void {
  if (isDrawn(thing)) into.push(thing);
  for (const child of thing.children) if (all || child.visible) collect(child, all, into);
}

export function createPrograms(renderer: WebGLRenderer, camera: Camera, scene: Scene): Programs {
  const gl = renderer.getContext();
  /** three.js lets go of a program's text with its first use, so each gets that as soon as it is ready. */
  const used = new WeakSet<Built>();
  /** Whoever still has something to hand over, the latest last. */
  const calls: object[] = [];
  /** How many are not ready, of all or of these. One whose material is gone is no longer among them. */
  function waiting(own?: ReadonlySet<Built>): number {
    let count = 0;
    for (const program of (renderer.info.programs ?? []) as unknown as Built[]) {
      if (used.has(program)) continue;
      if (program.isReady()) {
        program.getUniforms();
        used.add(program);
      } else if (!own || own.has(program)) count++;
    }
    return count;
  }
  return {
    ahead: renderer.extensions.has('KHR_parallel_shader_compile'),
    async build(things, all, most, pause, on = () => true) {
      const drawn: Drawn[] = [];
      for (const thing of things) collect(thing, all, drawn);
      const goesOn = (): boolean => on() && !gl.isContextLost();
      const call = {};
      calls.push(call);
      try {
        for (const each of drawn) {
          while (goesOn() && (calls.at(-1) !== call || waiting() >= most())) await pause();
          if (!goesOn()) return;
          for (const material of [each.material].flat()) eachCut(material, all, () => renderer.compile(each, camera, scene));
        }
      } finally {
        calls.splice(calls.indexOf(call), 1);
      }
      const own = new Set<Built>();
      for (const material of drawn.flatMap((each) => each.material)) {
        for (const program of (renderer.properties.get(material) as Kept).programs?.values() ?? []) own.add(program);
      }
      while (goesOn() && waiting(own) > 0) await pause();
    },
  };
}
