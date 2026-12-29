import { DirectionalLight, HemisphereLight, Vector3, type Scene } from 'three';
import type { ArenaMood, Graphics } from '../../core/contracts';
import { DUSK_AIR, LAYER_NOT_MIRRORED, LAYER_OCCLUDERS, PLACE_LIGHT, SHADOW_METRES } from '../shared';
import { SUN_DIR, SUN_LIGHT } from '../sun';

const SUN_DISTANCE = 30;
/** Texels along one side of the shadow map, and how many of them an edge is spread over. */
const QUALITY: Record<Graphics['shadows'], { size: number; radius: number }> = {
  low: { size: 1024, radius: 1 },
  medium: { size: 1536, radius: 1.9 },
  high: { size: 2048, radius: 3 },
};

/** The sun with its shadow map, and the light of the sky. */
export class Sunlight {
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly dir = new Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z).normalize();
  private readonly right = new Vector3(0, 1, 0).cross(this.dir).normalize();
  private readonly up = this.dir.clone().cross(this.right);
  private readonly snapped = new Vector3();

  constructor(scene: Scene) {
    const { sun, sky } = this;
    this.setMood('dusk');
    sun.castShadow = true;
    // Only fighters cast and only floor and wall receive, so nothing can stripe itself. A larger bias opens a gap under the feet.
    sun.shadow.bias = -0.0001;
    const box = sun.shadow.camera;
    box.left = box.bottom = -SHADOW_METRES / 2;
    box.right = box.top = SHADOW_METRES / 2;
    box.near = 1;
    box.far = SUN_DISTANCE * 2;
    // The map may be drawn during the mirror pass, whose camera leaves things out.
    box.layers.enable(LAYER_NOT_MIRRORED);
    // The stand-ins need no light, but a pass that sees none makes three.js look up every lit program again each frame.
    sun.layers.enable(LAYER_OCCLUDERS);
    sky.layers.enable(LAYER_OCCLUDERS);
    scene.add(sun, sun.target, sky);
  }

  setMood(mood: ArenaMood): void {
    // `dusk` means no ultimate is on: then it is the place's own light.
    const own = mood === 'dusk';
    const { color, strength, sky } = own ? PLACE_LIGHT : SUN_LIGHT[mood];
    const { skyColor, groundColor } = own ? PLACE_LIGHT : DUSK_AIR;
    this.sun.color.set(color);
    this.sun.intensity = strength;
    this.sky.intensity = sky;
    this.sky.color.set(skyColor);
    this.sky.groundColor.set(groundColor);
  }

  setQuality(quality: Graphics['shadows']): void {
    const { size, radius } = QUALITY[quality];
    const { shadow } = this.sun;
    shadow.radius = radius;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    // three.js makes a new map of the new size.
    shadow.map?.depthTexture?.dispose();
    shadow.map?.dispose();
    shadow.map = null;
  }

  /** The map went with the old graphics. */
  drop(): void {
    this.sun.shadow.map = null;
  }

  /** Moves the shadow box in whole texels so edges do not crawl. */
  follow(focus: Vector3): void {
    const { dir, right, up, snapped, sun } = this;
    const texel = SHADOW_METRES / sun.shadow.mapSize.x;
    snapped
      .copy(right).multiplyScalar(Math.round(focus.dot(right) / texel) * texel)
      .addScaledVector(up, Math.round(focus.dot(up) / texel) * texel)
      .addScaledVector(dir, focus.dot(dir));
    sun.target.position.copy(snapped);
    sun.position.copy(snapped).addScaledVector(dir, SUN_DISTANCE);
  }
}
