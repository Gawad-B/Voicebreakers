// Guards the text of the shaders only: no graphics chip compiles or draws them here. That they compile, and that a picture
// is lit, shaded and rimmed, is checked by the case `graphics` of `tests/e2e/update.mjs`.
import type { ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { SURFACE_FRAGMENT, SURFACE_VERTEX } from '../../src/characters/surfaceShader';
import { SEWN } from '../../src/characters/voss/figureCloth';
import { NOT_DRAWN, outlineMaterial, OUTLINE_WIDTHS, setOutlineResolution } from '../../src/render/toon';

/** The red, green and blue of a colour the shader names. */
function colour(name: string): [number, number, number] {
  const found = new RegExp(`const vec3 ${name} = vec3\\( ([\\d.]+), ([\\d.]+), ([\\d.]+) \\);`).exec(SURFACE_FRAGMENT);
  if (!found) throw new Error(`no colour ${name}`);
  return [Number(found[1]), Number(found[2]), Number(found[3])];
}

/** The text from one line of the shader to the next one named. */
function part(from: string, to: string): string {
  const start = SURFACE_FRAGMENT.indexOf(from);
  const end = SURFACE_FRAGMENT.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw new Error(`no part from ${from}`);
  return SURFACE_FRAGMENT.slice(start, end);
}

const step = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

type Known = Record<string, number | Record<string, number> | ((...of: number[]) => number)>;

/** What a line of the shader comes to, worked out here: `found` catches a formula that has only plain numbers in it. */
function worth(text: string, found: RegExp, known: Known): number {
  const formula = found.exec(text)?.[1];
  if (!formula) throw new Error(`no formula ${found}`);
  const words: Record<string, unknown> = {
    smoothstep: step, clamp: (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)),
    max: Math.max, min: Math.min, abs: Math.abs, sqrt: Math.sqrt, ...known,
  };
  return Number(new Function(...Object.keys(words), `return ${formula};`)(...Object.values(words)));
}

/** Statements that the next line does not go on from and that nothing ends: such a text does not compile. */
function unended(text: string): string[] {
  const lines = text.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((line) => line.replace(/\/\/.*/, '').trim())
    .filter((line) => line && !line.startsWith('#'));
  let open = 0;
  return lines.filter((line, i) => {
    open += line.split('(').length - line.split(')').length;
    return open === 0 && !/[;{},]$|[-+*/?:=&|]$/.test(line) && !/^[-+*/?:&|{.]/.test(lines[i + 1] ?? '') && !/^(if|else|for)\b/.test(line);
  });
}

describe('the fighters\' shading', () => {
  it('ends every statement', () => {
    const { vertexShader, fragmentShader } = outlineMaterial({ color: 0, widthPx: 2, surface: true }) as ShaderMaterial;
    for (const text of [SURFACE_VERTEX, SURFACE_FRAGMENT, vertexShader, fragmentShader]) expect(unended(text)).toEqual([]);
  });

  // A `discard` anywhere in a program costs a fifth of the picture on this chip, so only the face may have one.
  it('cuts nothing out of a body', () => {
    const bodies = SURFACE_FRAGMENT.replace(/#ifdef FACE[\s\S]*?(#else|#endif)/g, '$1');
    expect(bodies).not.toMatch(/\bdiscard\b/);
  });

  it('shades toward plum, and lights the rim cool', () => {
    for (const name of ['SHADE', 'SHADE_SKIN', 'DEEP', 'DEEP_SKIN', 'PLUM']) {
      const [r, g, b] = colour(name);
      expect(g, name).toBeLessThan(Math.min(r, b));
    }
    for (const name of ['SHADE', 'DEEP', 'PLUM']) expect(colour(name)[2], name).toBeGreaterThan(colour(name)[0]);
    // Skin stays warm.
    for (const name of ['SHADE_SKIN', 'DEEP_SKIN']) expect(colour(name)[0], name).toBeGreaterThan(colour(name)[2]);
    expect(SURFACE_FRAGMENT).toMatch(/shaded = [^;]*SHADE_SKIN : SHADE\b/);
    expect(SURFACE_FRAGMENT).toMatch(/shadeSide = [^;]*\bPLUM\b/);
    const [r, g, b] = colour('RIM_COOL');
    expect(b).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(r);
  });

  it('hatches the shade and leaves the light alone', () => {
    const hatched = (lit: number) => worth(SURFACE_FRAGMENT, /color \*= ([^;]*\bstroke\b[^;]*);/, { stroke: 1, lit, apart: 0 });
    expect(hatched(1)).toBe(1);
    expect(hatched(0)).toBeLessThan(0.95);
  });

  it('gives cloth and leather no shine', () => {
    const soft = part('} else if ( material == 4 ) {', 'if ( material == 5 || metal ) {');
    expect(soft).toContain('material == 0');
    expect(soft).not.toMatch(/halfway|toHalf|glossHalf|rimView|\bview\b|reflect\(|pow\(/);
  });
});

describe('the drawn metal and the rim', () => {
  // Stepped pictures of the surroundings read as glossy plastic: metal is two flat tones and a glint.
  it('mirrors no picture in metal', () => {
    const metal = part('if ( material == 5 || metal ) {', 'A tight fold darkens');
    expect(metal).not.toMatch(/around\(|photograph\(|texture/);
  });

  // Without a bound on its width on screen the rim floods any flat panel that is seen at a slant, and one thinner than two
  // pixels falls apart into dots.
  it('keeps both rims a line of some pixels, or none on what is too narrow', () => {
    const line = (off: number, broad = 1, toward = 0.2) => worth(SURFACE_FRAGMENT, /float onEdge = ([^;]*);/, { off, broad, toward });
    expect(line(0.5)).toBe(1);
    expect(line(1.5)).toBeGreaterThan(0.9);
    expect(line(4)).toBe(0);
    expect(line(0.5, 0)).toBe(0);
    expect(line(0.5, 1, -0.5)).toBe(0);
    const broad = (radius: number) => worth(SURFACE_FRAGMENT, /float broad = ([^;]*);/, { toward: 0.5, turned: (2 / radius) ** 2 });
    expect(broad(50)).toBe(1);
    expect(broad(8)).toBe(0);
    expect(SURFACE_FRAGMENT).toMatch(/rise = [^;]*dFdx\( even \)/);
    expect(SURFACE_FRAGMENT).toMatch(/float off = [^;]*length\( rise \)/);
  });

  it('puts the cool rim on the side turned from the sun and the warm one on the other', () => {
    const cool = (facing: number, onEdge = 1) => worth(SURFACE_FRAGMENT, /float cool = ([^;]*);/, { facing, onEdge, open: 1 });
    const warm = (facing: number, onEdge = 1) => worth(SURFACE_FRAGMENT, /float rim = ([^;]*);/, { facing, onEdge, behind: 1 });
    expect(cool(-0.5)).toBeGreaterThan(0.8);
    expect(cool(0.5)).toBe(0);
    expect(warm(0.5)).toBeGreaterThan(0.8);
    expect(warm(-0.5)).toBe(0);
    expect(cool(-0.5, 0) + warm(0.5, 0)).toBe(0);
    // Down the middle of a face it would be a scar.
    const onFace = (x: number) => worth(SURFACE_FRAGMENT, /cool \*= ([^;]*);/, { vRest: { x } });
    expect(onFace(0)).toBe(0);
    expect(onFace(0.1)).toBeLessThan(0.5);
  });
});

describe('the outline', () => {
  const ink = outlineMaterial({ color: 0x140d18, widthPx: 2, surface: true }) as ShaderMaterial;
  /** How many pixels of the canvas a line is wide, at a fight's distance. */
  const width = (part: number, uPixel = 1) => worth(ink.vertexShader, /\bwidth = (clamp[^;]*);/, {
    uWidth: 2, uPixel, mvPosition: { z: -6 }, LINE_MIN: OUTLINE_WIDTHS.min, LINE_MAX: OUTLINE_WIDTHS.max,
    share: worth(ink.vertexShader, /float share = ([^;]*);/, { aSurf: { w: part } }),
  });

  it('varies from a hair line to a bold one', () => {
    expect(OUTLINE_WIDTHS.max).toBeGreaterThanOrEqual(3);
    expect(OUTLINE_WIDTHS.max).toBeLessThanOrEqual(4.5);
    expect(ink.defines).toMatchObject({ LINE_MIN: OUTLINE_WIDTHS.min.toFixed(2), LINE_MAX: OUTLINE_WIDTHS.max.toFixed(2) });
    expect(width(1)).toBeGreaterThan(2 * width(0.4));
  });

  // Less than one drawn pixel comes out as dots, and the lower settings draw fewer pixels than the canvas has.
  it('is never thinner than a drawn pixel, and a bold line is alike at every resolution', () => {
    for (const scale of [1, 0.9, 0.75, 0.5]) {
      setOutlineResolution(1600, 900, scale);
      const pixel = Number(ink.uniforms.uPixel!.value);
      expect(width(0, pixel) * scale, `at ${scale}`).toBeGreaterThanOrEqual(1);
      expect(width(1, pixel), `at ${scale}`).toBe(width(1));
    }
    setOutlineResolution(1920, 1080);
  });

  // A line of a brightness of its own glows in the dark moods.
  it('takes its light from the sun, as the shade does', () => {
    expect(ink.lights).toBe(true);
    expect(ink.vertexShader).toMatch(/reaches \+= [^;]*directionalLights/);
    expect(ink.vertexShader).toMatch(/vLine = [^;]*\breaches\b[^;]*uColor[^;]*\breaches\b/);
  });

  it('draws only what brings its own shade', () => {
    const drawn = part('if ( vShade.r + vShade.g + vShade.b > 0.0 ) {', 'float open = vSurf.z;');
    expect(drawn).toContain('drawnLook( material, base, dark )');
    expect(drawn).toMatch(/return;\s*\}/);
    // A body without the attribute must read nothing there, not what the last one left behind.
    const material = outlineMaterial({ color: 0, widthPx: 2, surface: true }) as ShaderMaterial;
    expect(NOT_DRAWN.aShade).toEqual([0, 0, 0]);
    expect(material.defaultAttributeValues).toBe(NOT_DRAWN);
  });

  // A face that lit up whole would flash white with every turn.
  it('gives drawn gold a glint that is a spot or a narrow streak, and none where it is sewn to cloth', () => {
    const drawn = part('vec3 drawnLook(', 'void main()');
    const glint = (toKey: number, sweep: number, level: number): number => worth(drawn, /float glint = ([^;]*);/, {
      toKey, sweep, level, mix: (a = 0, b = 0, t = 0) => a + (b - a) * t,
    });
    const streak = Array.from({ length: 100 }, (_, i) => glint(1, i / 100, 1)).filter((g) => g > 0).length;
    expect(streak).toBeGreaterThan(0);
    expect(streak).toBeLessThan(12);
    expect(glint(0.99, 0, 0)).toBeGreaterThan(0);
    expect(glint(0.95, 1, 0)).toBeLessThan(0);
    expect(SEWN).toBeLessThan(Number(/min\( glint, open - ([\d.]+) \)/.exec(drawn)?.[1]));
  });

  // Seen from straight above there is no direction to the viewer's side, and what is made from none is no number.
  it('has a light for every place the viewer may stand', () => {
    const drawn = part('vec3 drawnLook(', 'void main()');
    expect(drawn).toMatch(/near = normalize\( vec3\( view\.x, 0\.0, view\.z \+ 1e-4 \) \)/);
    // The language leaves a step undefined whose first border is not the lower one.
    for (const [, from, to] of drawn.matchAll(/smoothstep\( (-?[\d.]+), (-?[\d.]+),/g)) expect(Number(from)).toBeLessThan(Number(to));
  });

  it('fades a drawn line out from half a pixel down', () => {
    const shown = (drawn: number): number => worth(ink.vertexShader, /float shown = ([^;]*);/, { drawn });
    expect(shown(0.2)).toBe(0);
    expect(shown(0.45)).toBeGreaterThan(0.3);
    expect(shown(0.45)).toBeLessThan(0.7);
    expect(shown(0.7)).toBe(1);
  });

  it('keeps every drawn colour below the glow', () => {
    const drawn = part('vec3 drawnLook(', 'void main()');
    expect(Number(/return min\( color, ([\d.]+) \);/.exec(drawn)?.[1])).toBeLessThan(1.35);
  });
});
