/**
 * The fighters' own shading, in world space: drawn bands of light, plum shade and a deeper shade, a thin cool rim on
 * the side turned from the sun, and on top of it what each material does with light. The same code draws the face,
 * with FACE defined.
 *
 * A vertex with a colour in the shade (`aShade`) takes another way: two flat tones chosen by hand, as in a drawing. It
 * leaves `main` early, so what is said above of bands, grain and creases does not touch it, nor the other way round.
 */
import { CAUSTICS_GLSL } from '../render/arena/caustics';
import { FLASH_GLSL, OCCLUSION_GLSL, SHADOW_METRES } from '../render/shared';

/**
 * GLSL: the light that comes out of the last pass's film curve as this colour. The curve takes red from teal and sinks
 * dark cloth, and a colour picked by hand has to arrive as it was picked. Fitted to the colours in `SHADES` and those
 * near them: no channel is off by more than 4 of 255.
 */
const DEVELOP_GLSL = /* glsl */ `
vec3 develop( vec3 c ) {
  vec3 m = max( mat3( 0.5782, 0.1024, -0.0125, 0.5971, 1.1262, 0.1622, 0.0383, -0.0123, 1.211 ) * c, 1e-6 );
  m *= 1.1203 + 0.09363 / ( m + 0.04725 ) + 1.2339 * m * m * m;
  return max( mat3( 1.3773, -0.1368, 0.0117, -0.7792, 0.683, -0.0962, -0.0455, 0.0097, 0.5637 ) * m, 0.0 );
}
`;

export const SURFACE_VERTEX = /* glsl */ `
#include <common>
#include <color_pars_vertex>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
attribute vec4 aSurf;
attribute float aThin;
attribute vec2 aSeam;
attribute vec3 aShade;
${DEVELOP_GLSL}
varying vec3 vShade;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vRest;
varying vec4 vSurf;
varying vec2 vSeam;
varying vec4 vSun;
varying float vThin;
varying vec3 vAhead;
#ifdef FACE
uniform vec2 uCell;
attribute vec4 tangent;
varying vec2 vUv;
#endif
void main() {
  #include <color_vertex>
  vShade = aShade;
  if ( aShade.r + aShade.g + aShade.b > 0.0 ) {
    vColor.rgb = develop( vColor.rgb );
    vShade = develop( aShade );
  }
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vec4 world = modelMatrix * vec4( transformed, 1.0 );
  vWorld = world.xyz;
  vNormalW = mat3( modelMatrix ) * objectNormal;
  vRest = position;
  vThin = aThin;
  vSurf = aSurf;
  vSeam = aSeam;
  vAhead = vec3( 0.0 );
  if ( aSurf.x > 1.5 && aSurf.x < 2.5 && aShade.r + aShade.g + aShade.b > 0.0 ) {
    // How far a drawn face is turned to the viewer: 1 straight at them, 0 in profile. The painted face lies in its bone's own
    // frame and brings its forward along; on the body that is the rest pose's, moved by the bones.
    #ifdef FACE
    vec3 ahead = tangent.xyz;
    #else
    vec3 ahead = vec3( 0.0, 0.0, 1.0 );
    #ifdef USE_SKINNING
    ahead = ( skinMatrix * vec4( ahead, 0.0 ) ).xyz;
    #endif
    #endif
    // The whole of it and not only its level part, that swings about when the head tips back and is next to nothing.
    vAhead = normalize( mat3( modelMatrix ) * ahead );
    vSeam.y = dot( vAhead, normalize( cameraPosition - world.xyz ) );
  }
  vSun = vec4( 0.0 );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  // Looked up a little off the surface, so a fighter does not stripe itself and the floor's shadow is left alone. By the
  // map's own texels: further than its stripes need, and a chin's shadow on the collar right under it is torn to shreds.
  float off = ${(1.2 * SHADOW_METRES).toFixed(1)} / directionalLightShadows[ 0 ].shadowMapSize.x;
  vSun = directionalShadowMatrix[ 0 ] * vec4( world.xyz + normalize( vNormalW ) * off, 1.0 );
  // Drawn cloth that hangs loose is looked up her own height nearer to the sun: her legs, arms and blade would cast
  // nothing but rags on it. What stands further off still darkens it.
  if ( abs( aThin ) > 0.5 && aShade.r + aShade.g + aShade.b > 0.0 ) {
    mat4 m = directionalShadowMatrix[ 0 ];
    vSun.z -= 1.9 * length( vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z ) );
  }
  #endif
  #ifdef FACE
  vUv = uv * vec2( 0.25, 0.25 ) + uCell;
  #endif
  #include <fog_vertex>
}`;

export const SURFACE_FRAGMENT = /* glsl */ `
#include <common>
#include <color_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
${FLASH_GLSL}
${OCCLUSION_GLSL}
${CAUSTICS_GLSL}
${DEVELOP_GLSL}
uniform float uScattering;
uniform samplerCube uSurroundings;
uniform float uSurroundingsLod;
uniform float uDetail;
uniform float uGlow;
uniform vec3 uGlowColor;
#ifdef FACE
uniform sampler2D uAtlas;
varying vec2 vUv;
#endif
varying vec3 vShade;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vRest;
varying vec4 vSurf;
varying vec2 vSeam;
varying vec4 vSun;
varying float vThin;
varying vec3 vAhead;

const vec3 LUMA = vec3( 0.2126, 0.7152, 0.0722 );
// Shade is cool, toward plum, and gently on skin, which stays warm. The deeper band goes further the same way.
const vec3 SHADE = vec3( 0.7, 0.53, 0.71 );
const vec3 SHADE_SKIN = vec3( 0.92, 0.69, 0.76 );
const vec3 DEEP = vec3( 0.7, 0.57, 0.72 );
const vec3 DEEP_SKIN = vec3( 0.8, 0.62, 0.72 );
// What of the sun's strength has bounced into the shade, coloured.
const vec3 BOUNCE = vec3( 0.25, 0.14, 0.19 );
const vec3 BOUNCE_SKIN = vec3( 0.23, 0.14, 0.19 );
const vec3 AMBIENT_COOL = vec3( 0.8, 0.66, 0.68 );
// Yellow and red have no blue to keep, and multiplying alone turns their shade brown: part of it is turned to plum.
const vec3 PLUM = vec3( 1.25, 0.72, 1.75 );
// And what fills the shade of dark cloth, which has too little colour of its own to show any there.
const vec3 PLUM_FILL = vec3( 0.17, 0.065, 0.24 );
// What a cold sun is turned toward on skin, as bright as it was.
const vec3 WARM = vec3( 1.3, 0.94, 0.72 );
const vec3 RIM_COOL = vec3( 0.3, 0.48, 1.0 );
// The photo studio's light on what is turned to it, and the hue of its shade: there a drawn colour comes out as picked.
const vec3 STUDIO = vec3( 1.002, 0.914, 0.839 );
const vec3 STUDIO_AIR = vec3( 0.9, 0.994, 1.356 );

float hash( vec3 p ) {
  p = fract( p * 0.3183099 + 0.1 );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float noise( vec3 at ) {
  vec3 i = floor( at );
  vec3 f = fract( at );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
/** Which way \`noise\` rises, for bumps: the same field and its slope along x, y and z. */
vec3 noiseSlope( vec3 at ) {
  vec3 i = floor( at );
  vec3 f = fract( at );
  vec3 u = f * f * ( 3.0 - 2.0 * f );
  float a = hash( i );
  float b = hash( i + vec3( 1, 0, 0 ) );
  float c = hash( i + vec3( 0, 1, 0 ) );
  float d = hash( i + vec3( 1, 1, 0 ) );
  float e = hash( i + vec3( 0, 0, 1 ) );
  float g = hash( i + vec3( 1, 0, 1 ) );
  float h = hash( i + vec3( 0, 1, 1 ) );
  float k = hash( i + vec3( 1, 1, 1 ) );
  float xy = a - b - c + d;
  float yz = a - c - e + h;
  float zx = a - b - e + g;
  float all = - a + b + c - d + e - g - h + k;
  return 6.0 * f * ( 1.0 - f ) * vec3(
    b - a + xy * u.y + zx * u.z + all * u.y * u.z,
    c - a + yz * u.z + xy * u.x + all * u.z * u.x,
    e - a + zx * u.x + yz * u.y + all * u.x * u.y );
}
/** 0 below the edge and 1 above, smoothed over about a pixel and never over more than two degrees. */
float edge( float at, float value ) {
  float w = clamp( fwidth( value ) * 0.8, 0.004, 0.035 );
  return smoothstep( at - w, at + w, value );
}

/** How much of the sun the shadow map lets through here, before its border is made clean. */
float sunShare = 1.0;

/** 1 in the sun, 0 in shadow, with one clean border. */
float sunShadow() {
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
  if ( ! receiveShadow ) return 1.0;
  vec3 c = vSun.xyz / vSun.w;
  c.z += directionalLightShadows[ 0 ].shadowBias;
  if ( c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0 ) return 1.0;
  // Sixteen looks over seven texels, the middle ones counting most: stairs in the map melt into one line.
  vec2 t = 1.6 / directionalLightShadows[ 0 ].shadowMapSize;
  float s = 0.0;
  for ( int y = 0; y < 4; y ++ ) {
    for ( int x = 0; x < 4; x ++ ) {
      float weight = ( x == 0 || x == 3 ? 1.0 : 3.0 ) * ( y == 0 || y == 3 ? 1.0 : 3.0 ) / 64.0;
      s += weight * texture( directionalShadowMap[ 0 ], vec3( c.xy + ( vec2( x, y ) - 1.5 ) * t, c.z ) );
    }
  }
  sunShare = s;
  float w = clamp( fwidth( s ), 0.02, 0.2 );
  return smoothstep( 0.5 - w, 0.5 + w, s );
  #else
  return 1.0;
  #endif
}

/** The light that reaches a side from everywhere but the sun. */
vec3 ambient( vec3 n ) {
  if ( uSurroundingsLod > 0.0 ) return textureLod( uSurroundings, n, uSurroundingsLod - 1.0 ).rgb;
  #if NUM_HEMI_LIGHTS > 0
  return getHemisphereLightIrradiance( hemisphereLights[ 0 ], normalize( mat3( viewMatrix ) * n ) ) * RECIPROCAL_PI;
  #else
  return vec3( 0.3 );
  #endif
}

/** 0 below nothing and 1 above it, over about a pixel however fast the value runs. */
float line( float value ) {
  float w = clamp( fwidth( value ) * 0.75, 1e-4, 0.5 );
  return smoothstep( -w, w, value );
}

/** The drawn way: flat tones with one clean border, and what little each material adds to them. */
vec3 drawnLook( int material, vec3 base, vec3 dark ) {
  vec3 n = normalize( vNormalW );
  vec3 view = normalize( cameraPosition - vWorld );
  vec3 sun = vec3( 0.0, 1.0, 0.0 );
  vec3 sunColor = vec3( 0.0 );
  #if NUM_DIR_LIGHTS > 0
  sun = inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix );
  sunColor = directionalLights[ 0 ].color * RECIPROCAL_PI;
  #endif
  bool skin = material == 1 || material == 2;
  bool metal = material >= 6;

  // One light for the whole of her, or a flat tone would not be flat. She takes on about half of the place's strength and
  // hue, less of the hue on skin; only where there is next to no light does she go dark with everything else.
  vec3 air = ambient( vec3( 0.0, 1.0, 0.0 ) );
  vec3 place = ( sunColor * 0.86 + air * 0.3 ) / STUDIO;
  float strength = dot( place, LUMA ) + 1e-4;
  vec3 light = mix( vec3( 1.0 ), place / strength, skin ? 0.28 : 0.42 ) * ( strength * 1.45 / ( strength + 0.45 ) );
  vec3 dim = light * mix( vec3( 1.0 ), air / ( dot( air, LUMA ) + 1e-4 ) / STUDIO_AIR, skin ? 0.12 : 0.25 );

  float open = vSurf.z;
  float facing = dot( n, sun );
  // The light she is drawn by leans a third of the way to the viewer's side, and further the more the sun stands behind
  // her: she would be nothing but shade there. The rim tells where the sun is. Looked down on from straight above, no
  // side is the viewer's.
  vec3 near = normalize( vec3( view.x, 0.0, view.z + 1e-4 ) );
  vec3 key = normalize( mix( sun, near + vec3( 0.0, 0.3, 0.0 ), 0.58 - 0.25 * smoothstep( -0.7, 0.1, dot( sun, near ) ) ) );
  float toward = dot( n, key );
  float side = toward - 0.08;
  // A face has a light of its own, from between the viewer and the way it looks: wherever the sun stands, eyes, nose and
  // mouth are lit, and no more than the far cheek and jaw fall into shade.
  if ( material == 2 ) side = dot( n, normalize( near + vAhead * 0.7 + sun * 0.2 + vec3( 0.0, 0.2, 0.0 ) ) ) - 0.16;
  // From the side its planes are drawn in shade, and they draw in to nothing as it turns to the viewer: from the front they
  // would be dirt on it.
  float plane = material == 2 ? vSeam.x + 0.62 * smoothstep( 0.2, 0.86, abs( vSeam.y ) ) : 1.0;
  // Nor does the lining of loose cloth ask for the sun: twisted as it swings, it would show the light in rags. Its shade
  // is all painted.
  if ( material == 0 && vThin < -0.5 ) side = 1.0;
  side = min( side, open - 0.45 );
  float lit = line( side );
  // The planes of a face are a half tone, and only the hollow of the eye is as deep as shade.
  if ( material == 2 ) lit *= mix( 0.32 * line( plane + 0.2 ), 1.0, line( plane ) );
  // Metal shows its planes and hair its painted shade: a map this coarse would only spot them. A face takes no shadow.
  if ( lit > 0.0 && material != 2 && material != 3 && ! metal ) {
    // Nor does cloth that the sun only grazes: the map's stairs would be drawn out into rags on it.
    sunShadow();
    lit *= line( 0.5 - ( 1.0 - sunShare ) * smoothstep( 0.12, 0.4, facing ) );
  }

  vec3 color = mix( dark * dim, base * light, lit );
  color *= 1.0 - 0.28 * ( 1.0 - line( open - 0.15 ) );

  if ( skin ) {
    // A few pixels of warmth along the border, inside the shade.
    float past = - side / max( fwidth( side ), 1e-5 );
    color *= mix( vec3( 1.0 ), vec3( 1.22, 1.0, 0.95 ), ( 1.0 - lit ) * ( 1.0 - smoothstep( 1.0, 3.2, past ) ) );
  } else if ( material == 3 ) {
    // \`along\` holds the lock's number and, behind the point, where its shine lies.
    float number = floor( vSeam.y + 0.001 );
    float at = vSeam.y - number;
    if ( number > 0.0 ) {
      // A few fine strands drawn down each lock, no two alike; from too far away to be lines they are left out.
      float strand = 0.0;
      for ( float i = 0.0; i < 3.0; i ++ ) {
        float a = fract( number * 0.618 + i * 0.37 );
        float start = 0.05 + 0.3 * fract( number * 0.381 + i * 0.71 );
        float on = ( vSeam.x - start ) / ( 0.3 + 0.4 * a );
        float thick = 0.05 * min( on * 6.0, 1.0 - on );
        strand = max( strand, line( thick - abs( vThin + 0.85 - ( i + a ) * 0.58 - 0.12 * on ) ) );
      }
      strand *= 1.0 - smoothstep( 0.03, 0.09, fwidth( vThin ) );
      color = mix( color, mix( dark * dim * 0.8, dark * dim, lit ), strand * 0.75 );
      // Where one lock lies on the next its edge is drawn, about as thick as the outline, with a pale line inside the
      // upper one. A lock only a few pixels wide would be nothing but edges.
      float pixel = fwidth( vThin );
      float inside = 1.0 - abs( vThin );
      float drawn = 1.0 - smoothstep( 0.12, 0.3, pixel );
      float upper = smoothstep( 0.1, 0.6, vThin * dFdy( vThin ) / max( pixel, 1e-5 ) );
      color += ( base * 2.0 + 0.025 ) * light * line( 2.9 * pixel - inside ) * upper * drawn * line( open - 0.15 );
      color = mix( color, dark * dim * 0.4, line( 1.4 * pixel - inside ) * 0.85 * drawn );
    }
    if ( at > 0.01 ) {
      // The shine: short slanting strokes that slide a little as the head or the viewer turns.
      float jag = abs( fract( vThin * 2.6 + vSeam.x * 3.0 + number * 0.37 ) - 0.5 ) * 2.0;
      float off = vSeam.x - at - 0.1 * ( view.y - n.y + 0.4 ) - 0.05 * sin( vThin * 5.0 + number );
      float shine = line( 0.045 - abs( off ) ) * line( jag - 0.7 ) * line( 0.7 - abs( vThin ) );
      color = mix( color, base * light * vec3( 2.3, 2.1, 1.9 ), shine * lit * 0.4 );
    }
  } else if ( metal ) {
    // Planes in three tones, told by where they send the viewer's eye: down is deep, level its own, up pale.
    vec3 mirrored = reflect( - view, n );
    float value = mirrored.y * 0.8 + toward * 0.55;
    // A flat plane is not all one tone: a slanting streak lies over it, and wanders as it turns. Round metal has borders enough.
    float sweep = abs( fract( dot( vRest, vec3( 5.0, 8.0, 6.0 ) ) + mirrored.x * 0.8 + mirrored.y * 0.6 ) - 0.5 ) * 2.0;
    float level = 1.0 - smoothstep( 0.002, 0.012, length( fwidth( n ) ) );
    value += 0.4 * max( sweep - 0.55, 0.0 ) * level;
    vec3 own = base * light;
    color = mix( dark * dim, own, line( value + 0.08 ) * line( open - 0.45 ) );
    color = mix( color, own * 1.38 + 0.045 * light, line( min( value - 0.62, open - 0.45 ) ) );
    // The glint is a spot on what is round and a narrow streak across a flat plane, never the whole of it. Gold sewn to
    // cloth has none: it is painted a little less than open.
    float toKey = dot( mirrored, normalize( sun + vec3( 0.0, 0.5, 0.0 ) ) );
    float glint = mix( toKey - 0.978, min( toKey - 0.93, sweep - 0.92 ), level );
    color = mix( color, vec3( 1.25, 1.12, 0.92 ) * light, line( min( glint, open - 0.95 ) ) );
  }

  // On a round form the square of it rises evenly from the outline inwards, so how fast tells how many pixels off it is.
  float seen = dot( n, view );
  float even = seen * abs( seen );
  float rise = length( vec2( dFdx( even ), dFdy( even ) ) );
  vec3 turnX = dFdx( n );
  vec3 turnY = dFdy( n );
  if ( seen > -0.2 && abs( even ) < 3.0 * rise ) {
    float wide = 1.0 - smoothstep( 0.04, 0.115, max( abs( seen ), 0.35 ) * sqrt( dot( turnX, turnX ) + dot( turnY, turnY ) ) );
    float edge = wide * ( 1.0 - smoothstep( 1.3, 2.6, abs( even ) / rise ) );
    // Thin and cool on the side turned from the sun; hide has a paler one along what looks up. Hair has its own.
    float behind = 1.0 - smoothstep( -0.45, 0.35, dot( sun, view ) );
    float blue = edge * ( 1.0 - smoothstep( 0.0, 0.3, facing ) ) * ( 1.0 - behind ) * ( material == 2 || material == 3 ? 0.0 : skin ? 0.35 : 0.8 );
    color += ( min( base, 0.35 ) * 0.5 + 0.05 ) * RIM_COOL * light * blue;
    if ( material == 4 ) color += ( base * 1.6 + 0.02 ) * light * edge * smoothstep( 0.0, 0.3, facing );
    // And warm all round where the sun stands behind her, most along what looks up to it.
    color += mix( base, vec3( 1.0 ), 0.35 ) * sunColor * edge * smoothstep( -0.45, 0.35, facing ) * behind * ( 0.4 + 0.6 * open ) * ( material == 2 ? 0.35 : 0.9 );
  }
  // Pale metal is not a lamp: past this it would begin to glow.
  return min( color, 1.3 );
}

void main() {
  int material = int( vSurf.x + 0.5 );
  bool skin = material == 1 || material == 2;
  bool metal = material >= 6;
  #ifdef FACE
  vec4 paint = texture2D( uAtlas, vUv );
  if ( paint.a < 0.004 ) discard;
  vec3 base = paint.rgb;
  float alpha = paint.a;
  #else
  vec3 base = vColor.rgb;
  float alpha = 1.0;
  #endif

  if ( vShade.r + vShade.g + vShade.b > 0.0 ) {
    vec3 dark = vShade;
    #ifdef FACE
    // What is drawn on the face dims as its skin does, but no further than skin in the shade: painted shade stays as it is.
    base = develop( base );
    dark = max( base * vShade / vColor.rgb, min( base, vShade ) );
    #endif
    vec3 drawn = drawnLook( material, base, dark );
    drawn += base * max( - vSurf.y, 0.0 );
    drawn = mix( drawn, uGlowColor * 2.6 + 0.25, max( vSurf.y, 0.0 ) * uGlow );
    if ( uFlashColor.r + uFlashColor.g + uFlashColor.b > 0.0 ) {
      vec3 toFlash = normalize( uFlashPlace - vWorld );
      drawn += ( base + 0.012 ) * flashLight( vWorld, toFlash ) * line( dot( normalize( vNormalW ), toFlash ) - 0.1 );
    }
    gl_FragColor = vec4( drawn, alpha );
    #include <colorspace_fragment>
    #include <fog_fragment>
    return;
  }

  vec3 n = normalize( vNormalW );
  vec3 view = normalize( cameraPosition - vWorld );
  vec3 sun = vec3( 0.0, 1.0, 0.0 );
  vec3 sunColor = vec3( 0.0 );
  #if NUM_DIR_LIGHTS > 0
  sun = inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix );
  sunColor = directionalLights[ 0 ].color * RECIPROCAL_PI;
  #endif
  float open = vSurf.z;
  // Read well toward the sky: a band keeps one tone across a round form and does not look blown up.
  vec3 amb = ambient( n * 0.4 + vec3( 0.0, 0.45, 0.0 ) );
  // Never so dark or so strongly tinted that a face is lost.
  amb = mix( amb, vec3( dot( amb, LUMA ) ), 0.25 ) + vec3( 0.045, 0.045, 0.07 );
  float sunLuma = dot( sunColor, LUMA );
  if ( skin && sunColor.b > sunColor.r ) {
    // Moonlight would turn faces grey.
    float cold = min( ( sunColor.b - sunColor.r ) / sunLuma, 1.0 ) * 0.5;
    sunColor = mix( sunColor, sunLuma * WARM, cold );
    amb = mix( amb, dot( amb, LUMA ) * WARM, cold );
  }
  vec3 creaseTint = skin ? vec3( 0.62, 0.45, 0.45 ) : vec3( 0.42, 0.37, 0.5 );
  // What of the light from all around gets in here, tinted as the creases are.
  vec3 reached = vec3( 1.0 );
  float air = openness();
  if ( air < 1.0 ) {
    // Weak on skin and weakest on a face. On a body what is half shut counts as shut and what is nearly open as open,
    // so folds read at a glance and flat places stay as they were. Eased in the worked-out creases: nothing turns black.
    float eased = smoothstep( 0.15, 0.95, open );
    reached = material == 2
      ? mix( vec3( 1.0 ), creaseTint * 0.5, min( ( 1.0 - air ) * 1.8, 1.0 ) * 0.35 * ( 0.4 + 0.6 * eased ) )
      : mix( vec3( 1.0 ), creaseTint * 0.75, smoothstep( 0.02, 0.22, 1.0 - air ) * ( skin ? 0.6 : 1.0 ) * ( 0.65 + 0.35 * eased ) );
    amb *= reached;
  }

  float facing = dot( n, sun );
  // The face is smooth and takes no shadow from the map: its fringe is drawn.
  // A fold is drawn in shade even where the sun could reach it.
  float lit = material == 2 ? edge( -0.1, facing ) : edge( 0.0, min( facing - 0.06, skin || metal ? 1.0 : open - 0.45 ) );
  // The map is read only where its answer counts.
  if ( material != 2 && lit > 0.0 ) lit *= sunShadow();

  float luma = dot( base, LUMA );
  vec3 rich = max( mix( vec3( luma ), base, 1.28 ), 0.0 );
  // Dark things are lifted a little, so light and shade can be told apart on them.
  vec3 albedo = base + base * ( 0.028 / ( luma + 0.02 ) );
  vec3 shaded = ( rich + rich * ( 0.008 / ( luma + 0.02 ) ) ) * ( skin ? SHADE_SKIN : SHADE );
  // Bright cloth, red and skin are left alone: their shade has colour enough.
  float others = max( base.g, base.b );
  float most = max( base.r, others );
  float dark = skin ? 0.0 : saturate( 1.6 - 4.1 * most - 8.0 * ( most - others ) );
  shaded *= 1.0 + 0.45 * dark;

  vec3 lightSide = albedo * ( sunColor * 0.86 + amb * 0.3 );
  // No sun reaches the shade itself: what of it is there has bounced about, and is shut out like the rest.
  vec3 shadeSide = shaded * ( amb * ( skin ? vec3( 0.72 ) : AMBIENT_COOL ) + sunLuma * ( skin ? BOUNCE_SKIN : BOUNCE ) * reached );
  shadeSide = mix( shadeSide, dot( shadeSide, LUMA ) * PLUM, skin ? 0.06 : 0.2 );
  shadeSide += PLUM_FILL * ( dark * ( most + 0.012 ) * sunLuma * ( 0.4 + 0.6 * reached.r ) );
  vec3 color = mix( shadeSide, lightSide, lit );
  // The third band, inside the shade only: folds, undersides and what is turned right away. A face keeps two.
  float deep = 0.0;
  if ( material != 2 ) {
    deep = ( 1.0 - lit ) * ( 1.0 - edge( 0.0, min( facing + 0.5, min( open - 0.62, n.y + 0.55 ) ) ) );
    color *= mix( vec3( 1.0 ), skin ? DEEP_SKIN : DEEP, deep * ( 1.0 - 0.3 * dark ) );
  }

  float toward = dot( n, view );
  float rimView = 1.0 - saturate( toward );
  // On a round form the square of it rises evenly from the outline inwards, so how fast tells how many pixels off the
  // outline is. A flat panel seen at a slant hardly rises, so it counts as far off. Read here, outside every branch, like
  // how much the form turns over a pixel.
  float even = toward * abs( toward );
  vec2 rise = vec2( dFdx( even ), dFdy( even ) );
  vec3 turnX = dFdx( n );
  vec3 turnY = dFdy( n );
  // Never nothing, even looking straight into the sun.
  vec3 halfway = normalize( sun + view + n * 0.001 );
  float toHalf = saturate( dot( n, halfway ) );

  vec3 detail = vec3( 1.0 );
  float fine = 0.0;
  vec3 restX = vec3( 0.0 );
  vec3 restY = vec3( 0.0 );
  if ( uDetail > 0.5 ) {
    // How much of the model one pixel covers: a pattern fades before it can shimmer.
    restX = dFdx( vRest );
    restY = dFdy( vRest );
    fine = length( abs( restX ) + abs( restY ) );
  }

  // Bumps and uneven polish: for leather, enamel and metal, never for the edge between light and shade.
  vec3 gloss = n;
  float polish = 0.0;
  if ( uDetail > 0.5 && material >= 4 ) {
    float grain = material == 4 ? 100.0 : 75.0;
    float near = 1.0 - smoothstep( 0.22 / grain, 0.38 / grain, fine );
    if ( near > 0.0 ) {
      // Metal only barely: a mirror shows the least dent as a blot.
      float height = material == 4 ? 0.22 : 0.018;
      vec3 slope = noiseSlope( vRest * grain );
      gloss = normalize( n - ( slope - n * dot( slope, n ) ) * height * near );
    }
    if ( metal && fine < 0.01 ) {
      // Worn in patches. Read from the place alone: a direction that turns, as round a ring, would stripe it.
      float worn = smoothstep( 0.3, 0.7, noise( vRest * 32.0 ) ) * 2.0 - 1.0;
      polish = worn * ( 1.0 - smoothstep( 0.004, 0.01, fine ) ) * 0.6;
    }
  }
  float glossHalf = saturate( dot( gloss, halfway ) );

  float thin = vThin;
  // Down the middle of a face only the outline counts as thin, or the nose would stand out of it like a lamp.
  if ( material == 2 ) thin *= mix( smoothstep( 0.4, 0.85, rimView ), 1.0, smoothstep( 0.035, 0.07, abs( vRest.x ) ) );

  if ( skin ) {
    if ( uScattering > 0.5 ) {
      // Past the edge red reaches furthest into the shade, then green, then blue: widest where the flesh is thin.
      float past = ( material == 2 ? -0.1 : 0.06 ) - facing;
      // The same along the border of a cast shadow, where the sun is already partly in sight.
      vec3 reach = past > 0.0
        ? 1.0 - smoothstep( vec3( 0.0 ), mix( 0.12, 0.6, thin ) * vec3( 1.0, 0.6, 0.4 ), vec3( past ) )
        : smoothstep( vec3( 0.02, 0.18, 0.32 ), vec3( 0.55 ), vec3( sunShare ) );
      // Light that wandered inside comes out warm: all of the shade, more where thin.
      color *= mix( vec3( 1.0 ), vec3( 1.18, 0.98, 1.0 ) + vec3( 0.25, 0.04, 0.0 ) * thin, 1.0 - lit );
      color = mix( color, max( color, lightSide ), reach * ( 1.0 - lit ) * vec3( 0.8, 0.45, 0.34 ) );
    } else {
      // Warmer beside the edge, on the lit side.
      float band = lit * ( 1.0 - smoothstep( 0.1, 0.3, facing + ( material == 2 ? 0.16 : 0.0 ) ) );
      color *= mix( vec3( 1.0 ), vec3( 1.1, 0.82, 0.74 ), band );
    }
    // No more than a hint: skin is not polished.
    color += albedo * sunColor * edge( 0.99, toHalf ) * lit * 0.04;
  } else if ( material == 3 ) {
    // Hair alone of the soft things shines: one small band round the head, broken into points and by the locks, that
    // slides as the head or the light turns. The points are steady on the head, so it stays drawn and never crawls.
    float round = atan( vRest.x, vRest.z + 0.01 );
    float jag = abs( fract( round * 3.4 ) - 0.5 ) * 0.3 + abs( fract( round * 8.3 + 0.3 ) - 0.5 ) * 0.16 - 0.12;
    vec2 outward = normalize( n.xz + vec2( 1e-4 ) );
    float height = n.y - 0.3 * view.y - 0.14 * dot( outward, normalize( sun.xz + vec2( 1e-4 ) ) );
    float band = 1.0 - edge( 0.075, abs( height - 0.34 - jag * 0.42 ) );
    color *= 1.0 + smoothstep( 0.45, 1.0, vSeam.x ) * 0.4;
    vec3 shine = ( albedo * 3.0 + 0.02 ) * ( sunColor * 1.15 + amb * 0.6 );
    float shown = ( 0.3 + 0.7 * lit ) * smoothstep( 0.15, 0.6, dot( outward, normalize( view.xz + vec2( 1e-4 ) ) ) ) * open;
    color = mix( color, shine, band * shown * 0.75 );
  } else if ( material == 4 ) {
    // No shine, only edges rubbed pale, and the grain as light and dark where the sun rakes it.
    float bend = length( fwidth( n ) ) / max( 1e-4, length( fwidth( vWorld ) ) );
    if ( bend > 55.0 ) {
      float worn = smoothstep( 55.0, 110.0, bend ) * smoothstep( 0.35, 0.65, noise( vRest * 130.0 ) );
      color += ( albedo * 0.9 + 0.01 ) * ( sunColor * lit + amb ) * worn * 0.4;
    }
    if ( uDetail > 0.5 ) {
      detail *= 1.0 + clamp( dot( gloss - n, sun ) * 1.2, -0.2, 0.2 ) * lit;
      if ( fine < 0.003 ) detail *= 1.0 + ( noise( vRest * 420.0 ) - 0.5 ) * 0.34 * ( 1.0 - smoothstep( 0.0014, 0.003, fine ) );
    }
  } else if ( material == 0 && uDetail > 0.5 && fine < 0.0022 ) {
    float weave = sin( ( vRest.x + vRest.z ) * 1500.0 ) * sin( vRest.y * 1500.0 );
    detail *= 1.0 + weave * 0.11 * ( 1.0 - smoothstep( 0.0011, 0.0022, fine ) );
  }

  if ( material == 5 || metal ) {
    // Metal is drawn, not mirrored: a dark plum tone and its own colour with a crisp border between them, and one bright
    // glint. Both move with the view. Where the polish is worn, the border wanders.
    vec3 mirrored = reflect( -view, gloss );
    float value = mirrored.y * 1.05 + facing * 0.35 + 0.18 + 0.26 * polish;
    float own = edge( 0.12, value );
    vec3 light = sunColor * 0.62 + amb * 0.55;
    // The glint sits toward the sun and somewhat above it: copper's is wider, iron's wide and dull.
    float toKey = dot( mirrored, normalize( sun + vec3( 0.0, 0.6, 0.0 ) ) );
    float glint = edge( ( material == 8 ? 0.93 : material == 7 ? 0.962 : 0.975 ) + 0.012 * polish, toKey );
    vec3 bright = mix( albedo, vec3( 1.0 ), material == 9 ? 0.65 : 0.4 ) * sunColor * glint * lit;
    if ( material == 5 ) {
      // Enamel keeps its colour and only glints.
      color += albedo * light * own * 0.1 + bright * 0.26 + sunColor * edge( 0.975, glossHalf ) * lit * 0.22;
    } else {
      color = albedo * light * mix( vec3( 0.42, 0.29, 0.74 ), vec3( 1.2 ), own * ( 0.35 + 0.65 * lit ) );
      color += bright * ( material == 8 ? 0.5 : 2.0 );
    }
  }

  // A tight fold darkens the lit side too, about half as much as the shade; metal mirrors the sun from either.
  if ( material != 2 && air < 1.0 ) color *= mix( vec3( 1.0 ), reached, metal || material == 5 ? 0.55 : 0.48 * lit );

  // Seams and hems sewn.
  if ( uDetail > 0.5 && vSeam.x < 0.02 && fine < 0.0028 && material != 3 && ! metal ) {
    float fade = 1.0 - smoothstep( 0.0012, 0.0028, fine );
    float stitch = 1.0 - smoothstep( 0.0008, 0.0008 + fine, abs( vSeam.x - 0.0085 ) );
    stitch *= step( 0.42, fract( vSeam.y / 0.011 ) );
    float groove = 1.0 - smoothstep( 0.0006, 0.0006 + fine, abs( vSeam.x - 0.0035 ) );
    color = mix( color, color * 1.9 + 0.025 * ( sunColor + amb ), stitch * fade );
    color *= 1.0 - groove * fade * 0.3;
  }
  color *= detail;

  // Creases are darker and richer, never spotted. The bands draw the folds, so on a body this stays short of them.
  if ( open < 0.95 ) color *= material == 2 ? mix( creaseTint, vec3( 1.0 ), smoothstep( 0.15, 0.95, open ) )
    : mix( mix( creaseTint, vec3( 1.0 ), 0.35 ), vec3( 1.0 ), smoothstep( 0.15, 0.75, open ) );

  if ( uDetail > 0.5 && ( material == 0 || material == 4 ) ) {
    // Fine hatching in the shade, drawn on the body itself, ten millimetres apart: only close up can tell the lines.
    float apart = fine * 100.0;
    if ( apart < 0.34 && lit < 1.0 ) {
      float wave = abs( fract( dot( vRest, vec3( 55.0, 75.0, 36.0 ) ) ) - 0.5 ) * 2.0;
      float stroke = 1.0 - smoothstep( 0.4 - apart, 0.4 + apart, wave );
      // Where a round form faces the way the strokes are stacked, they would close to rings.
      float facesStack = abs( dot( normalize( cross( restX, restY ) + 1e-9 ), vec3( 0.552, 0.752, 0.361 ) ) );
      stroke *= 1.0 - smoothstep( 0.5, 0.75, facesStack );
      color *= 1.0 - stroke * ( 1.0 - lit ) * ( 1.0 - smoothstep( 0.18, 0.34, apart ) ) * 0.17;
    }
    // Worn toward the floor: a little darker and greyer at hems and boots.
    if ( vRest.y < 0.6 ) {
      float low = 1.0 - smoothstep( 0.05, 0.6, vRest.y );
      color = mix( color, vec3( dot( color, LUMA ) ), low * 0.12 ) * ( 1.0 - low * 0.12 );
    }
  }

  // Only within three pixels of an edge. A lining whose light's normal points away is none.
  if ( toward > -0.25 && even * even < 9.0 * dot( rise, rise ) ) {
    float off = abs( even ) / length( rise );
    // Two pixels wide, or not a line: what is too narrow for that takes a softer and weaker light, since a thinner line
    // breaks into dots. What is smoothed over is one over the form's radius in pixels: twenty-five are wide enough for all of
    // it, eight take none. Limbs have few sides, so close to the edge the normal says too little of that: hence the floor.
    float turned = dot( turnX, turnX ) + dot( turnY, turnY );
    float broad = 1.0 - smoothstep( 0.04, 0.115, max( abs( toward ), 0.35 ) * sqrt( turned ) );
    float onEdge = broad * ( 1.0 - smoothstep( 1.5 * broad, 2.9, off ) ) * smoothstep( -0.25, -0.1, toward );
    // A light rim where the sun stands behind.
    float behind = smoothstep( 0.35, -0.45, dot( sun, view ) );
    float rim = onEdge * smoothstep( -0.05, 0.35, facing ) * behind;
    color += mix( albedo, vec3( 1.0 ), 0.35 ) * sunColor * rim * open * ( material == 2 ? 0.35 : 0.9 );
    // And a thin cool one all along the side turned from the sun, that sets warm fighters off the warm stage. On a face
    // it is faint, and never crosses its middle.
    float cool = onEdge * ( 1.0 - smoothstep( 0.0, 0.24, facing ) ) * ( 0.4 + 0.6 * open );
    if ( material == 2 ) cool *= 0.3 * smoothstep( 0.05, 0.07, abs( vRest.x ) );
    color += ( albedo * 0.55 + 0.075 ) * RIM_COOL * cool;
  }

  // Sun from behind comes through what is thin: ears, fingers and nostrils red, hair and loose cloth in their own colour.
  if ( uScattering > 0.5 && thin > 0.0 ) {
    // Most when looking toward the sun; some on any thin side that faces away from it, lit from the other one.
    float against = smoothstep( 0.1, 0.75, -dot( view, sun ) ) * ( 1.0 - 0.6 * lit );
    float soaked = max( against, 0.5 * ( 1.0 - smoothstep( -0.4, 0.1, facing ) ) );
    if ( soaked > 0.0 ) {
      float through = soaked * thin * ( 0.45 + 0.55 * rimView );
      vec3 own = max( mix( vec3( luma ), base, 1.7 ), 0.0 );
      vec3 glows = skin ? vec3( 0.85, 0.17, 0.05 ) : material == 3 ? own * 7.0 + 0.008 : own * 0.9;
      color += glows * sunColor * through;
    }
  }

  // Sunlight thrown up by the puddles, never past the lit side.
  float thrown = causticThrown( vWorld, n );
  if ( thrown > 0.0 ) color = min( color + albedo * sunColor * thrown, max( color, lightSide ) );

  #ifdef FACE
  // The eyes hold some light of their own.
  color += paint.rgb * smoothstep( 0.45, 0.9, dot( paint.rgb, LUMA ) ) * 0.14;
  #endif

  color += base * max( -vSurf.y, 0.0 );
  color = mix( color, uGlowColor * 2.6 + 0.25, max( vSurf.y, 0.0 ) * uGlow );

  if ( uFlashColor.r + uFlashColor.g + uFlashColor.b > 0.0 ) {
    vec3 toFlash = normalize( uFlashPlace - vWorld );
    float side = dot( n, toFlash );
    vec3 flash = flashLight( vWorld, toFlash ) * ( 0.5 * edge( 0.08, side ) + 0.5 * edge( 0.62, side ) );
    color += ( albedo + 0.012 ) * flash * ( metal ? 0.5 : 1.0 );
    if ( metal ) color += mix( albedo, vec3( 1.0 ), 0.4 ) * flash * edge( 0.9, dot( reflect( -view, n ), toFlash ) ) * 3.0;
  }

  gl_FragColor = vec4( color, alpha );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
