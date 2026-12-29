import {
  BackSide, Color, DataTexture, FrontSide, MeshToonMaterial, NearestFilter, RedFormat, ShaderMaterial,
  UniformsLib, UniformsUtils, Vector2,
} from 'three';
import type { Material, Side, Texture } from 'three';

export interface ToonOptions {
  color?: number;
  vertexColors?: boolean;
  map?: Texture | null;
  rim?: number;
  transparent?: boolean;
  side?: Side;
}

/** Ramp texels over dot(N, L) from -1 to 1: shadow below the terminator, one half tone, then full light. */
const RAMP = [120, 120, 120, 120, 120, 120, 120, 120, 180, 180, 180, 255, 255, 255, 255, 255];
let ramp: DataTexture | null = null;

function toonRamp(): DataTexture {
  if (!ramp) {
    ramp = new DataTexture(new Uint8Array(RAMP), RAMP.length, 1, RedFormat);
    ramp.minFilter = NearestFilter;
    ramp.magFilter = NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
}

export function toonMaterial(opts: ToonOptions = {}): MeshToonMaterial {
  const material = new MeshToonMaterial({
    color: opts.color ?? 0xffffff,
    vertexColors: opts.vertexColors ?? false,
    map: opts.map ?? null,
    gradientMap: toonRamp(),
    transparent: opts.transparent ?? false,
    side: opts.side ?? FrontSide,
  });
  const uniforms = { uRim: { value: opts.rim ?? 0.35 }, uRimColor: { value: new Color(0xc4b8ff) } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimColor;')
      .replace('#include <opaque_fragment>', `
        float rimFacing = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        outgoingLight += mix( diffuseColor.rgb, vec3( 1.0 ), 0.3 ) * uRimColor * smoothstep( 0.55, 0.9, rimFacing ) * uRim;
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'vb-toon';
  return material;
}

const resolution = { value: new Vector2(1920, 1080) };
/** How many pixels of the canvas one drawn pixel covers. */
const pixel = { value: 1 };

/** The canvas in pixels, and the share of them that is drawn. */
export function setOutlineResolution(width: number, height: number, scale = 1): void {
  resolution.value.set(Math.max(1, width), Math.max(1, height));
  pixel.value = 1 / scale;
}

/**
 * The thinnest and the thickest line of a fighter's outline. The thinnest counts drawn pixels, since less than one comes
 * out dotted, and the thickest those of the canvas, so that a bold line looks alike at every resolution.
 */
export const OUTLINE_WIDTHS = { min: 1, max: 4.2 } as const;

/**
 * What a geometry without these attributes reads. Without the last one it would read whatever another program left there,
 * and a fighter that has no drawn colours might be shaded as one that has.
 */
export const NOT_DRAWN: ShaderMaterial['defaultAttributeValues'] & { aShade: [number, number, number] } =
  { color: [1, 1, 1], uv: [0, 0], uv1: [0, 0], aShade: [0, 0, 0] };

const OUTLINE_VERTEX = `
#include <common>
#include <color_pars_vertex>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
uniform float uWidth;
uniform vec2 uResolution;
#ifdef SURFACE
uniform vec3 uColor;
uniform float uPixel;
#if NUM_DIR_LIGHTS > 0
struct DirectionalLight { vec3 direction; vec3 color; };
uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
#endif
attribute vec4 aSurf;
attribute vec3 aHull;
attribute vec3 aShade;
varying vec3 vLine;
#endif
void main() {
  #include <color_vertex>
  #include <beginnormal_vertex>
  #ifdef SURFACE
  objectNormal = aHull;
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vec3 viewNormal = normalize( normalMatrix * objectNormal );
  vec2 offset = ( projectionMatrix * vec4( viewNormal, 0.0 ) ).xy * uResolution;
  float len = length( offset );
  offset = len > 1e-5 ? offset / len : vec2( 0.0 );
  float width = uWidth;
  #ifdef SURFACE
  // Full at fight distance and heavier close up. The part's share counts more than in proportion, so the outline of the
  // whole and of what is carried is bold and the small inner forms are hair lines, never quite gone.
  float share = aSurf.w * sqrt( aSurf.w ) * 1.2;
  width = clamp( uWidth * share * clamp( sqrt( 6.0 / max( 0.1, -mvPosition.z ) ), 0.7, 1.75 ), LINE_MIN * uPixel, LINE_MAX );
  // The colour it surrounds, deep and toward plum, and ink on top where it is bold. In no more light than the deepest
  // shade gets: a line that kept its brightness would glow in the dark. On skin it is a little softer.
  vec3 reaches = vec3( 0.036, 0.03, 0.047 );
  #if NUM_DIR_LIGHTS > 0
  reaches += dot( directionalLights[ 0 ].color, vec3( 0.2126, 0.7152, 0.0722 ) ) * RECIPROCAL_PI * vec3( 0.25, 0.14, 0.19 );
  #endif
  vec3 rich = max( mix( vec3( dot( vColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), vColor.rgb, 1.45 ), 0.0 );
  bool skin = aSurf.x > 0.5 && aSurf.x < 2.5;
  vLine = rich * reaches * ( skin ? vec3( 0.6, 0.35, 0.45 ) : vec3( 0.35, 0.21, 0.36 ) )
    + uColor * smoothstep( 0.2, 0.75, aSurf.w ) * min( 1.0, reaches.r * 5.0 );
  if ( aShade.r + aShade.g + aShade.b > 0.0 ) {
    // Round what is drawn: thin, a third of its shade (less of a pale one) and a little ink, and as bright as she is in the light of the
    // place. Below half a pixel it fades out, since a full one would swallow piping and fingers from across the arena: it
    // grows thinner and takes on the shade it surrounds, so that it does not break into dots.
    float drawn = uWidth * share * 0.75 * clamp( sqrt( 6.0 / max( 0.1, -mvPosition.z ) ), 0.7, 1.75 );
    float shown = smoothstep( 0.25, 0.65, drawn );
    width = clamp( drawn, LINE_MIN * uPixel, LINE_MAX * 0.7 ) * shown;
    float pale = dot( aShade, vec3( 0.2126, 0.7152, 0.0722 ) );
    vLine = mix( aShade, aShade * 0.34 / ( 1.0 + 5.0 * pale ) + uColor * 0.3, shown ) * 1.45 * reaches.r / ( reaches.r + 0.13 );
  }
  #endif
  gl_Position.xy += offset * ( 2.0 * width / uResolution ) * gl_Position.w;
  #include <fog_vertex>
}`;

const OUTLINE_FRAGMENT = `
#include <common>
#include <color_pars_fragment>
#include <fog_pars_fragment>
#ifdef SURFACE
varying vec3 vLine;
#else
uniform vec3 uColor;
#endif
void main() {
  #ifdef SURFACE
  vec3 line = vLine;
  #else
  vec3 line = uColor;
  #endif
  gl_FragColor = vec4( line, 1.0 );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * Inverted hull: draw it as a second mesh sharing the geometry (and skeleton) of the one it outlines. With `surface`,
 * for a fighter's geometry, the line takes its colour and width from what it surrounds and `color` is added to it.
 */
export function outlineMaterial(opts: { color: number; widthPx: number; surface?: boolean }): Material {
  const material = new ShaderMaterial({
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog), ...(opts.surface ? UniformsUtils.clone(UniformsLib.lights) : {}),
      uColor: { value: new Color(opts.color) },
      uWidth: { value: opts.widthPx },
      uResolution: resolution,
      uPixel: pixel,
    },
    vertexShader: OUTLINE_VERTEX,
    fragmentShader: OUTLINE_FRAGMENT,
    defines: opts.surface ? { SURFACE: '', LINE_MIN: OUTLINE_WIDTHS.min.toFixed(2), LINE_MAX: OUTLINE_WIDTHS.max.toFixed(2) } : {},
    vertexColors: opts.surface ?? false,
    side: BackSide,
    fog: true,
    lights: opts.surface ?? false,
  });
  material.defaultAttributeValues = NOT_DRAWN;
  return material;
}
