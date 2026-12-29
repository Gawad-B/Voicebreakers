/** His bare forearms and his work gloves. Both are built as his left one; the right one is mirrored on its way into the mesh. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { forearm } from './armsFore';
import { mirrored } from './armsForm';
import { glove } from './armsGlove';

export function arms(b: MeshBuilder, rig: Rig): void {
  const one = (): void => {
    forearm(b);
    glove(b, rig);
  };
  one();
  mirrored(b, one);
}
