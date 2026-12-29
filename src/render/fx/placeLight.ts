/** GLSL for what takes light: the sky's or the surroundings' from above and below, and the sun's colour. */
export const PLACE_LIGHT_GLSL = /* glsl */ `
/** 1 where the light from above is itself orange, as in the boiler room: there warm things need a cool shade to be seen. */
float hotPlace(vec3 above) { return smoothstep(0.2, 0.5, (above.r - above.b) / max(above.r, 1e-3)); }
uniform samplerCube uSurroundings;
uniform float uSurroundingsLod;
// Declared here: three.js's own chunk for these only compiles in a fragment shader.
#if NUM_HEMI_LIGHTS > 0
struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
#endif
#if NUM_DIR_LIGHTS > 0
struct DirectionalLight { vec3 direction; vec3 color; };
uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
#endif
void placeLight(out vec3 above, out vec3 below, out vec3 sun) {
  above = vec3(0.3);
  below = vec3(0.15);
  sun = vec3(0.0);
  #if NUM_HEMI_LIGHTS > 0
    above = hemisphereLights[0].skyColor;
    below = hemisphereLights[0].groundColor;
  #endif
  if (uSurroundingsLod > 0.0) {
    above = textureLod(uSurroundings, vec3(0.0, 1.0, 0.0), uSurroundingsLod).rgb;
    below = textureLod(uSurroundings, vec3(0.0, -1.0, 0.0), uSurroundingsLod).rgb;
  }
  #if NUM_DIR_LIGHTS > 0
    sun = directionalLights[0].color;
  #endif
}
`;
