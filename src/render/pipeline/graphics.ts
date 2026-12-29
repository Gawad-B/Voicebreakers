import type { Graphics } from '../../core/contracts';

export function sameGraphics(a: Readonly<Graphics>, b: Readonly<Graphics>): boolean {
  return a.resolution === b.resolution && a.adaptive === b.adaptive && a.reflections === b.reflections
    && a.shadows === b.shadows && a.glow === b.glow && a.smoothing === b.smoothing
    && a.materials === b.materials && a.particles === b.particles && a.occlusion === b.occlusion
    && a.scattering === b.scattering && a.caustics === b.caustics && a.film === b.film;
}
