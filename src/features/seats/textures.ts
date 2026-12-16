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

/** Deep plum carpet with fibre noise and a woven pattern of small Negm stars. */
export function carpetTexture() {
  const [c, ctx] = canvas(512);
  const rand = rng(7);
  ctx.fillStyle = "#2a1320";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) {
    const v = rand();
    ctx.fillStyle = v > 0.5 ? `rgba(255,190,210,${0.035 * rand()})` : `rgba(0,0,0,${0.18 * rand()})`;
    ctx.fillRect(rand() * 512, rand() * 512, 1 + rand() * 2, 1);
  }
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = col * 128 + (row % 2 ? 64 : 0) + 32;
      const cy = row * 128 + 64;
      ctx.fillStyle = "rgba(242,193,78,0.16)";
      starPath(ctx, cx, cy, 14);
      ctx.fillStyle = "rgba(120,40,70,0.35)";
      starPath(ctx, cx, cy, 6);
    }
  }
  return finish(c, 6, 8);
}

/** Fabric-wrapped acoustic wall panels: tall panels, dark grooves, woven texture. */
export function wallTexture() {
  const [c, ctx] = canvas(512);
  const rand = rng(11);
  ctx.fillStyle = "#26121c";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,220,230,${0.03 * rand()})` : `rgba(0,0,0,${0.15 * rand()})`;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 1);
  }
  for (let x = 0; x <= 512; x += 128) {
    const g = ctx.createLinearGradient(x - 10, 0, x + 10, 0);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.45, "rgba(0,0,0,0.55)");
    g.addColorStop(0.55, "rgba(0,0,0,0.55)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 10, 0, 20, 512);
  }
  // A faint horizontal seam at panel height.
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(0, 255, 512, 3);
  return finish(c, 8, 2);
}

/** Velvet nap for seats and curtains: soft vertical streaks. */
export function velvetTexture() {
  const [c, ctx] = canvas(256);
  const rand = rng(3);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.06 * rand()})`;
    ctx.fillRect(rand() * 256, rand() * 256, 1, 2 + rand() * 6);
  }
  return finish(c, 1, 1);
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
