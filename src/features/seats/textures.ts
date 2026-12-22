import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace, type Texture } from "three";

/**
 * Procedural textures, drawn once on small canvases: no image downloads,
 * and every surface still has real material detail.
 */

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!] as const;
}

/** Seeded random, so the textures look the same on every visit. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finish(c: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): Texture {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  if (srgb) t.colorSpace = SRGBColorSpace;
  return t;
}

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  // The Negm four-point star.
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.12, cy - r * 0.12, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.12, cy + r * 0.12, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.12, cy + r * 0.12, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.12, cy - r * 0.12, cx, cy - r);
  ctx.fill();
}

/** Dark charcoal carpet with fibre noise and a faint woven pattern of small Negm stars. */
export function carpetTexture() {
  const [c, ctx] = canvas(512);
  const rand = rng(7);
  ctx.fillStyle = "#16141c";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) {
    const v = rand();
    ctx.fillStyle = v > 0.5 ? `rgba(200,210,255,${0.03 * rand()})` : `rgba(0,0,0,${0.2 * rand()})`;
    ctx.fillRect(rand() * 512, rand() * 512, 1 + rand() * 2, 1);
  }
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = col * 128 + (row % 2 ? 64 : 0) + 32;
      const cy = row * 128 + 64;
      ctx.fillStyle = "rgba(242,193,78,0.07)";
      starPath(ctx, cx, cy, 12);
    }
  }
  return finish(c, 6, 8);
}

/** Dark acoustic wall: tall fabric panels split by deep grooves, with a woven grain. */
export function wallTexture() {
  const [c, ctx] = canvas(512);
  const rand = rng(11);
  ctx.fillStyle = "#11131c";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    ctx.fillStyle = rand() > 0.5 ? `rgba(190,200,255,${0.025 * rand()})` : `rgba(0,0,0,${0.18 * rand()})`;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 1);
  }
  for (let x = 0; x <= 512; x += 64) {
    const g = ctx.createLinearGradient(x - 6, 0, x + 6, 0);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.5, "rgba(0,0,0,0.6)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 6, 0, 12, 512);
  }
  return finish(c, 8, 2);
}

/**
 * Velvet for the seats: a fine, even speckle of lighter and darker fibres,
 * like crushed cinema velvet seen up close. White-based, so instance colours tint it.
 */
export function velvetTexture() {
  const [c, ctx] = canvas(512);
  const rand = rng(3);
  ctx.fillStyle = "#e9e9e9";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60000; i++) {
    const v = rand();
    ctx.fillStyle = v > 0.55 ? `rgba(255,255,255,${0.5 * rand()})` : `rgba(0,0,0,${0.22 * rand()})`;
    const size = 1 + rand() * 1.6;
    ctx.fillRect(rand() * 512, rand() * 512, size, size);
  }
  return finish(c, 1, 1);
}

/**
 * The screen curtain, lit from below like the curtain in a modern cinema before the show:
 * one pleat across (light ridge, dark valley; the geometry repeats it once per pleat),
 * glowing pink-red at the hem and fading to deep crimson towards the top.
 */
export function curtainTexture() {
  const W = 64;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const rand = rng(19);
  // Height: bright hem at the bottom of the canvas (texture v = 0), dark at the top.
  const v = ctx.createLinearGradient(0, H, 0, 0);
  v.addColorStop(0, "#ff7a8c");
  v.addColorStop(0.08, "#f03a55");
  v.addColorStop(0.35, "#b8122c");
  v.addColorStop(0.75, "#5a0716");
  v.addColorStop(1, "#22030a");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  // Across: the pleat. Light catches the ridge, the valley falls into shadow.
  for (let x = 0; x < W; x++) {
    const ridge = 0.5 + 0.5 * Math.cos((x / W) * Math.PI * 2);
    ctx.fillStyle = ridge > 0.5 ? `rgba(255,170,185,${(ridge - 0.5) * 0.38})` : `rgba(0,0,0,${(0.5 - ridge) * 1.1})`;
    ctx.fillRect(x, 0, 1, H);
  }
  // Fine vertical threads.
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.12 * rand()})`;
    ctx.fillRect(rand() * W, rand() * H, 1, 4 + rand() * 20);
  }
  const t = new CanvasTexture(c);
  t.wrapS = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A soft round glow, for the light that lamps throw onto the walls. */
export function glowTexture() {
  const [c, ctx] = canvas(256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The average colour of an image, used to tint the light the screen throws on the room. */
export function averageColor(image: CanvasImageSource): Color {
  const [c, ctx] = canvas(16);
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
    void c;
    return new Color().setRGB(r / n / 255, g / n / 255, b / n / 255, SRGBColorSpace);
  } catch {
    return new Color(0xfff1dd);
  }
}
