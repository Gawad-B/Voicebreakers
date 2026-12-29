/** Where a button leads from what a fighter is doing. */
import type { AttackButton, FighterDef, MoveSlot, Routes } from '../core/types';

export function routeOf(def: FighterDef, from: keyof Routes, button: AttackButton, hot: boolean): MoveSlot | null {
  return (hot ? def.hotRoutes?.[from]?.[button] : undefined) ?? def.routes[from]?.[button] ?? null;
}
