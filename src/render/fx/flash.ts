import { Color, type Vector3 } from 'three';
import { clamp } from '../../core/math';
import { FLASH } from '../shared';

/** The light of a blow on everything around it, fading fast. There is one for the whole picture. */
export class Flash {
  private readonly color = new Color();
  private peak = 0;
  private age = 0;
  private seconds = 0.1;

  private get level(): number {
    if (this.age >= this.seconds) return 0;
    const left = 1 - this.age / this.seconds;
    return this.peak * left * left;
  }

  /** A weaker light does not cut off a stronger one still burning. */
  light(at: Vector3, color: number, strength: number): void {
    if (strength < this.level) return;
    this.color.set(color);
    this.peak = strength;
    this.age = 0;
    this.seconds = clamp(0.06 + 0.048 * strength, 0.1, 0.25);
    FLASH.uFlashPlace.value.set(at.x, Math.max(at.y, 0.35), at.z);
    FLASH.uFlashColor.value.copy(this.color).multiplyScalar(strength);
  }

  update(dt: number): void {
    if (this.peak === 0) return;
    this.age += dt;
    FLASH.uFlashColor.value.copy(this.color).multiplyScalar(this.level);
    if (this.age >= this.seconds) this.peak = 0;
  }

  clear(): void {
    this.peak = 0;
    FLASH.uFlashColor.value.setRGB(0, 0, 0);
  }
}
