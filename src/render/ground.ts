/** What the ground reads of `CONTACTS` and `CASTERS`, brought into the form that costs a pixel least. Once a frame. */
import { CASTERS, CONTACTS } from './shared';
import { SUN_DIR } from './sun';

/** How far the sun's direction reaches over the ground. */
const LEVEL = Math.hypot(SUN_DIR.x, SUN_DIR.z);
/** A little wider than the ball, for the soft edge. */
const SOFT = 0.15;
/** Beyond everything: a rectangle of nothing holds no place. */
const FAR = 1e6;

export function markGround(): void {
  const contacts = CONTACTS.uContacts.value;
  let west = FAR;
  let east = -FAR;
  let north = FAR;
  let south = -FAR;
  for (let i = 0; i < contacts.length; i++) {
    const { x, z, w } = contacts[i]!;
    if (w <= 0) continue;
    west = Math.min(west, x - w);
    east = Math.max(east, x + w);
    north = Math.min(north, z - w);
    south = Math.max(south, z + w);
  }
  CONTACTS.uContactsWithin.value.set(west, north, east, south);

  const casters = CASTERS.uCasters.value;
  const tracks = CASTERS.uCasterTracks.value;
  for (let i = 0; i < casters.length; i++) {
    const { x, y, z, w } = casters[i]!;
    const along = (x * SUN_DIR.x + z * SUN_DIR.z) / LEVEL;
    const across = (x * SUN_DIR.z - z * SUN_DIR.x) / LEVEL;
    // The sun's rays that pass a ball meet the ground in an ellipse, which is a circle again once squeezed along the light.
    if (w > 0) tracks[i]!.set(along * SUN_DIR.y - y * LEVEL, across, (w + SOFT) ** 2, along / LEVEL);
    else tracks[i]!.set(0, 0, 0, 0);
  }
}
