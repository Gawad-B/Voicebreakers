import type { Cast } from '../../src/game/cast';

/** A cast that already has everyone of `actors`. */
export function fakeCast(actors: Record<string, object>): Cast {
  const present = Object.entries(actors).map(([id, actor]) => Object.assign(actor, { id, props: (actor as { props?: unknown }).props ?? null, scenery: (actor as { scenery?: unknown }).scenery ?? null }));
  return {
    present,
    has: (id: string) => id in actors,
    get: (id: string) => actors[id],
    want: async () => {},
  } as unknown as Cast;
}
