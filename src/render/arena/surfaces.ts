import {
  Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, RepeatWrapping, RGBAFormat,
  SRGBColorSpace, TextureLoader, Vector3, type Texture,
} from 'three';

/** Mean colour of each picture in linear light, and of the three roughnesses: what plain materials show. */
export interface Means { stone: Color; marble: Color; brass: Color; rough: Vector3 }

export interface Surfaces {
  stone: Texture;
  /** Red and green the stone's slope, blue its height, alpha its roughness. */
  bumps: DataTexture;
  /** Colour, with the roughness in alpha. */
  marble: DataTexture;
  brass: DataTexture;
  means: Means;
}

const SIZE = 1024;
const FILES = ['stone-color.jpg', 'stone-relief.jpg', 'marble-color.jpg', 'brass-color.jpg', 'rough.jpg'] as const;

function sample(texture: Texture, colour: boolean): void {
  texture.colorSpace = colour ? SRGBColorSpace : LinearSRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
}

/** One picture's colours with a channel of the roughness picture put into alpha. */
function packed(data: Uint8Array, rough: Uint8ClampedArray, channel: number, colour: boolean): DataTexture {
  for (let i = 0; i < data.length; i += 4) data[i + 3] = rough[i + channel]!;
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  sample(texture, colour);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Mean of one channel, 0..1, as it is stored. */
function meanOf(data: ArrayLike<number>, channel: number): number {
  let sum = 0;
  for (let i = channel; i < data.length; i += 4) sum += data[i]!;
  return sum / (255 * (data.length / 4));
}

const colourOf = (data: ArrayLike<number>): Color =>
  new Color().setRGB(meanOf(data, 0), meanOf(data, 1), meanOf(data, 2)).convertSRGBToLinear();

/** Loads them from `/textures/`. Rejects, naming the file, when one cannot be read. */
export async function loadSurfaces(): Promise<Surfaces> {
  const loader = new TextureLoader();
  const [stone, relief, marble, brass, rough] = await Promise.all(FILES.map(async (file) => {
    const url = `/textures/${file}`;
    try {
      return await loader.loadAsync(url);
    } catch {
      throw new Error(`Could not read ${url}`);
    }
  })) as [Texture, Texture, Texture, Texture, Texture];

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  // Bottom row first, as a picture is uploaded: bytes are not turned over on the way to the chip.
  ctx.setTransform(1, 0, 0, -1, 0, SIZE);
  const read = (texture: Texture): Uint8ClampedArray => {
    ctx.drawImage(texture.image as CanvasImageSource, 0, 0, SIZE, SIZE);
    return ctx.getImageData(0, 0, SIZE, SIZE).data;
  };
  const rgba = (texture: Texture): Uint8Array => new Uint8Array(read(texture).buffer);

  const roughness = read(rough);
  const stoneData = read(stone);
  const marbleData = rgba(marble);
  const brassData = rgba(brass);
  const means: Means = {
    stone: colourOf(stoneData), marble: colourOf(marbleData), brass: colourOf(brassData),
    rough: new Vector3(meanOf(roughness, 0), meanOf(roughness, 1), meanOf(roughness, 2)),
  };
  sample(stone, true);
  const surfaces: Surfaces = {
    stone,
    bumps: packed(rgba(relief), roughness, 0, false),
    marble: packed(marbleData, roughness, 1, true),
    brass: packed(brassData, roughness, 2, true),
    means,
  };
  canvas.width = canvas.height = 0;
  return surfaces;
}
