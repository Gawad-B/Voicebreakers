// The player's note: every neck as short as Tamsin's and Juno's. The chin above the shoulder joint, as a share of chin to crown.
import { describe, expect, it } from 'vitest';
import * as ibo from '../../src/characters/marrow/build';
import * as juno from '../../src/characters/kettle/build';
import * as marlo from '../../src/characters/beck/build';
import * as nell from '../../src/characters/thimble/build';
import * as quill from '../../src/characters/adaro/build';
import * as odalys from '../../src/characters/brine/build';
import * as sable from '../../src/characters/orrin/build';
import * as tamsin from '../../src/characters/voss/build';

describe('necks', () => {
  it.each(Object.entries({ tamsin, juno, ibo, quill, marlo, nell, sable, odalys }))('%s has a short neck', (_name, { HEAD, PROPORTIONS }) => {
    const share = (HEAD.chinY - PROPORTIONS.upperArm[1]) / HEAD.height;
    expect(share).toBeGreaterThan(0.36);
    expect(share).toBeLessThan(0.485);
  });
});
