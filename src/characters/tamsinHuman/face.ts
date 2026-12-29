import { humanFace } from '../human/face';
import { CROOKED, FACE } from '../tamsin';

/** Her own eyes, brows and crooked half smile, drawn for a grown face. The fringe is that of her hair, combed to her left. */
export const HUMAN_FACE = humanFace({
  ...FACE,
  eyeAspect: 0.62,
  fringe: [[0.02, 0.685], [0.1, 0.655], [0.19, 0.625], [0.27, 0.575], [0.33, 0.5]],
  fringeShade: 'rgba(96,36,40,0.34)',
}, { white: '#eee3dc', lid: 'rgba(92,40,34,0.75)', lip: '#8e4a44', lipLight: '#b26a5a', shade: 'rgba(110,50,40,0.34)' },
{ ...CROOKED, lid: 0.12, calm: [2, 3, -7], fierce: [4, -3, -6] });
