import {
  HalfFloatType, RGBAFormat, RGBFormat, UnsignedInt101111Type, WebGLRenderTarget,
  type RenderTargetOptions, type WebGLRenderer,
} from 'three';

/** Picks the pixel format of a linear HDR target with this many samples. */
export type HdrFormat = (samples: number) => RenderTargetOptions;

/** Packed floats take half the memory of half floats, but not every chip can draw into them. */
const PACKED: RenderTargetOptions = { type: UnsignedInt101111Type, format: RGBFormat };
const HALF: RenderTargetOptions = { type: HalfFloatType, format: RGBAFormat };

export function hdrFormat(gl: WebGL2RenderingContext): HdrFormat {
  const drawable = gl.getExtension('EXT_color_buffer_float') !== null;
  const counts: ArrayLike<number> = drawable
    ? (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES) as Int32Array | null) ?? []
    : [];
  const most = Array.from(counts).reduce((a, b) => Math.max(a, b), 0);
  return (samples) => (drawable && samples <= most ? PACKED : HALF);
}

/** Resizes and allocates at once, so that the next frame does not have to. */
export function fit(renderer: WebGLRenderer, target: WebGLRenderTarget, width: number, height: number): void {
  if (target.width !== width || target.height !== height) target.setSize(width, height);
  renderer.initRenderTarget(target);
}
