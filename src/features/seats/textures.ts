import { CanvasTexture, Color, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from "three";

/**
 * Procedural materials, drawn once on small canvases: no image downloads, and every
 * surface still has real detail. Each material has a colour map and a normal map
 * built from a height field, so fabric weave and carpet pile catch the light.
 */

/** Seeded random, so the textures look the same on every visit. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Tileable value noise on a size × size grid, `cells` cells across. */
function valueNoise(size: number, cells: number, seed: number) {
  const rand = rng(seed);
  const grid = Array.from({ length: cells * cells }, rand);
  const at = (x: number, y: number) => grid[((y + cells) % cells) * cells + ((x + cells) % cells)];
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cells, gy = (y / size) * cells;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      let fx = gx - x0, fy = gy - y0;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
      out[y * size + x] = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }
  }
  return out;
}

/** Sums octaves of value noise into a 0..1 field. */
function fbm(size: number, baseCells: number, octaves: number, seed: number) {
  const out = new Float32Array(size * size);
  let amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise(size, baseCells << o, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function toTexture(c: HTMLCanvasElement, srgb: boolean): Texture {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  return t;
}

/** A colour map from a 0..1 field, shading between two colours. */
function colourMap(size: number, field: Float32Array, dark: [number, number, number], light: [number, number, number]) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < field.length; i++) {
    const f = field[i];
    img.data[i * 4] = dark[0] + (light[0] - dark[0]) * f;
    img.data[i * 4 + 1] = dark[1] + (light[1] - dark[1]) * f;
    img.data[i * 4 + 2] = dark[2] + (light[2] - dark[2]) * f;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, true);
}

/** A tangent-space normal map from a tileable height field. */
function normalMap(size: number, height: Float32Array, strength: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const h = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (-dx / len) * 127.5 + 127.5;
      img.data[i + 1] = (dy / len) * 127.5 + 127.5;
      img.data[i + 2] = (1 / len) * 127.5 + 127.5;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, false);
}

export type Maps = { map: Texture; normalMap: Texture };

/**
 * Upholstery fabric: a fine plain weave with soft irregular fibres on top, the way
 * cinema seat fabric looks up close. The colour map is near-white with gentle
 * mottling, so each seat's instance colour sets the hue.
 */
export function upholsteryMaps(): Maps {
  const size = 512;
  const thread = 4; // pixels per thread
  const fibres = fbm(size, 64, 3, 5);
  const mottle = fbm(size, 4, 4, 9);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / thread, v = y / thread;
      const over = (Math.floor(u) + Math.floor(v)) & 1;
      const weave = over ? Math.sin(Math.PI * (u % 1)) : Math.sin(Math.PI * (v % 1));
      height[y * size + x] = weave * 0.55 + fibres[y * size + x] * 0.45;
    }
  }
  const tone = new Float32Array(size * size);
  for (let i = 0; i < tone.length; i++) tone[i] = 0.55 * mottle[i] + 0.45 * height[i];
  return { map: colourMap(size, tone, [200, 200, 200], [255, 255, 255]), normalMap: normalMap(size, height, 2.2) };
}

/** Cut-pile carpet, dark charcoal, with soft tufts and a little colour variation. */
export function carpetMaps(): Maps {
  const size = 512;
  const tufts = fbm(size, 96, 2, 21);
  const drift = fbm(size, 6, 3, 23);
  const height = new Float32Array(size * size);
  const tone = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) {
    height[i] = tufts[i];
    tone[i] = 0.6 * tufts[i] + 0.4 * drift[i];
  }
  return { map: colourMap(size, tone, [14, 14, 18], [44, 42, 50]), normalMap: normalMap(size, height, 3) };
}

/** Acoustic wall fabric: a coarser, slightly ribbed charcoal weave. */
export function acousticMaps(): Maps {
  const size = 256;
  const grain = fbm(size, 64, 2, 31);
  const height = new Float32Array(size * size);
  const tone = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const rib = 0.5 + 0.5 * Math.sin((x / size) * Math.PI * 2 * 48);
      height[i] = rib * 0.6 + grain[i] * 0.4;
      tone[i] = grain[i] * 0.7 + rib * 0.3;
    }
  }
  return { map: colourMap(size, tone, [22, 23, 28], [40, 41, 48]), normalMap: normalMap(size, height, 1.6) };
}

/**
 * Walnut for the wall slats: long grain running up the slat (v), with gentle waves,
 * darker figure lines and fine pores. Material colour can tint it (lighter or near-black).
 */
export function woodMaps(): Maps {
  const size = 512;
  const warp = fbm(size, 4, 4, 41);
  const pores = fbm(size, 128, 1, 43);
  const tone = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      // Grain lines run along y: vary across x, wobble slowly with y.
      const lines = 0.5 + 0.5 * Math.sin((x / size) * Math.PI * 2 * 14 + warp[i] * 9);
      const figure = Math.pow(lines, 3);
      tone[i] = 0.25 + 0.5 * (1 - figure) * (0.75 + 0.25 * warp[i]) + 0.12 * pores[i];
      height[i] = 0.7 * (1 - figure) + 0.3 * pores[i];
    }
  }
  return { map: colourMap(size, tone, [30, 17, 10], [120, 76, 46]), normalMap: normalMap(size, height, 0.8) };
}

/** The average colour of an image, used to tint the light the screen throws on the room. */
export function averageColor(image: CanvasImageSource): Color {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const ctx = c.getContext("2d")!;
  try {
    ctx.drawImage(image, 0, 0, 16, 16);
    const d = ctx.getImageData(0, 0, 16, 16).data;
    let r = 0,
      g = 0,
      b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    const n = d.length / 4;
    return new Color().setRGB(r / n / 255, g / n / 255, b / n / 255, SRGBColorSpace);
  } catch {
    return new Color(0xfff1dd);
  }
}
