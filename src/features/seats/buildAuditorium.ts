import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  RectAreaLight,
  Scene,
  ShaderMaterial,
  SpotLight,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  Vector4,
  type Material,
  type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ROWS, SCREEN, SCREEN_CENTER_Y, SCREEN_RADIUS, SEATS, type Seat } from "./auditorium";
import { carpetMaps, upholsteryMaps, woodMaps } from "./textures";

export const ROOM_HALF_WIDTH = 7.6;
// A cross-aisle walkway behind the last row, as in real cinemas (and room for the overview camera).
export const BACK_WALL_Z = ROWS[ROWS.length - 1].z + 6.5;
export const CEILING_Y = 8.5;
const PANEL_TOP = 7.1;

export type ThemeName = "red" | "blue" | "black";

/** A colour scheme for the room: seats, wood, lights and ceiling. */
type Theme = {
  seat: number;
  hover: number;
  selected: number;
  sheen: number;
  /** Seat side panels and the lower back shell. */
  trim: number;
  /** Multiplies the walnut texture: white keeps natural walnut, grey or black stains it. */
  wood: number;
  led: Color;
  ceiling: number;
  stars: Color;
};

export const THEMES: Record<ThemeName, Theme> = {
  // Deep red seats, natural walnut, warm amber light.
  red: { seat: 0x7d0c17, hover: 0xb8323f, selected: 0xd9a43a, sheen: 0xa8353f, trim: 0x1a1719, wood: 0x8a8a8a, led: new Color(1, 0.58, 0.28), ceiling: 0x030408, stars: new Color(1, 0.9, 0.75) },
  // Midnight-blue seats, smoked oak, cool white light.
  blue: { seat: 0x15224a, hover: 0x2c4385, selected: 0xd9a43a, sheen: 0x5a78c0, trim: 0x15161b, wood: 0x8c8c94, led: new Color(0.72, 0.84, 1), ceiling: 0x060a18, stars: new Color(0.85, 0.9, 1) },
  // Charcoal seats, ebony wood, gold light.
  black: { seat: 0x1c1c20, hover: 0x3a3a42, selected: 0xd9a43a, sheen: 0x77767e, trim: 0x101012, wood: 0x3c3836, led: new Color(1, 0.7, 0.32), ceiling: 0x050507, stars: new Color(1, 0.86, 0.62) },
};

const ROOM_BG = 0x040406;

/** What the screen shows: two stills and a crossfade between them, faded up from the dark screen. */
export type ScreenSurface = {
  material: ShaderMaterial;
  /** Puts a picture in slot 0 or 1, cropped to fill the wide screen. */
  setStill: (slot: 0 | 1, tex: Texture) => void;
  /** 0 shows slot 0, 1 shows slot 1. */
  setMix: (k: number) => void;
  /** How far each slot's picture has pushed in (1 = not at all), so a still feels like a moving shot. */
  setZoom: (slot: 0 | 1, zoom: number) => void;
};

export type Auditorium = {
  scene: Scene;
  /**
   * Meshes whose instances are seats: picking and colouring use these. Some have several
   * instances per seat (the back's three rolls); `userData.perSeat` says how many.
   */
  upholstery: InstancedMesh[];
  colors: { idle: Color; hover: Color; selected: Color };
  screen: ScreenSurface;
  /** 0 = house lights up before the show, 1 = lights down and the film playing. */
  setShow: (k: number) => void;
  /** The colour of the film, which the screen throws onto the room. */
  setFilmLight: (c: Color) => void;
  /** A soft pool of light from the ceiling on the chosen seat (or none). */
  highlightSeat: (seat: Seat | null) => void;
  /** Moves what moves while the film plays: dust in the beam and the flicker of the screen's light. */
  update: (seconds: number, pixelsPerMetre: number) => void;
  dispose: () => void;
};

/** A point on the screen's curve, `arc` metres along it from the middle, pushed `out` metres towards the seats. */
function onCurve(arc: number, out: number): [number, number] {
  const t = arc / SCREEN_RADIUS;
  return [Math.sin(t) * (SCREEN_RADIUS - out), SCREEN_RADIUS - Math.cos(t) * (SCREEN_RADIUS - out)];
}

/** Bends a flat plane (in x/y) round the screen's curve, `out` metres in front of it. */
function bend(geo: PlaneGeometry, out: number) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = onCurve(p.getX(i), out);
    p.setX(i, x);
    p.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** UVs from world position, so a texture keeps one scale across boxes of every size. */
function worldUV(geo: BufferGeometry, metresPerRepeat: number) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    if (ny >= nx && ny >= nz) uv.push(x / metresPerRepeat, z / metresPerRepeat);
    else if (nx >= nz) uv.push(z / metresPerRepeat, y / metresPerRepeat);
    else uv.push(x / metresPerRepeat, y / metresPerRepeat);
  }
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return geo;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new BoxGeometry(w, h, d).translate(x, y, z);
}

/** The dark screen before the show, and the film once it plays (crossfading between stills). */
function screenSurface(): ScreenSurface {
  const black = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  black.needsUpdate = true;
  const material = new ShaderMaterial({
    uniforms: {
      mapA: { value: black },
      mapB: { value: black },
      cropA: { value: new Vector4(1, 1, 0, 0) },
      cropB: { value: new Vector4(1, 1, 0, 0) },
      mixAB: { value: 0 },
      level: { value: 0 },
      zoomA: { value: 1 },
      zoomB: { value: 1 },
    },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform sampler2D mapA; uniform sampler2D mapB; uniform vec4 cropA; uniform vec4 cropB;
      uniform float mixAB; uniform float level; uniform float zoomA; uniform float zoomB; varying vec2 vUv;
      void main() {
        vec2 ua = (vUv - 0.5) / zoomA + 0.5;
        vec2 ub = (vUv - 0.5) / zoomB + 0.5;
        vec3 a = texture2D(mapA, ua * cropA.xy + cropA.zw).rgb;
        vec3 b = texture2D(mapB, ub * cropB.xy + cropB.zw).rgb;
        vec3 film = mix(a, b, mixAB) * 1.45;
        // A projection screen before the show: matte, faintly grey in the house lights.
        vec3 idle = vec3(0.035, 0.035, 0.04);
        gl_FragColor = vec4(mix(idle, film, level), 1.0);
      }`,
  });
  const aspect = SCREEN.width / SCREEN.height;
  return {
    material,
    setStill: (slot, tex) => {
      const img = tex.image as { width: number; height: number };
      // Crop the (usually 16:9) still to fill the 2.39:1 screen, keeping a little more of the top.
      const fill = Math.min(1, img.width / img.height / aspect);
      const crop = new Vector4(1, fill, 0, (1 - fill) * 0.6);
      const u = material.uniforms;
      const old = (slot === 0 ? u.mapA : u.mapB).value as Texture;
      if (old !== black && old !== (slot === 0 ? u.mapB : u.mapA).value) old.dispose();
      (slot === 0 ? u.mapA : u.mapB).value = tex;
      (slot === 0 ? u.cropA : u.cropB).value = crop;
    },
    setMix: (k) => {
      material.uniforms.mixAB.value = k;
    },
    setZoom: (slot, zoom) => {
      material.uniforms[slot === 0 ? "zoomA" : "zoomB"].value = zoom;
    },
  };
}

/** The projector's light through the haze, from the booth window to the screen. */
function beamMaterial() {
  return new ShaderMaterial({
    uniforms: { color: { value: new Color(1, 0.95, 0.88) }, strength: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform vec3 color; uniform float strength; varying vec2 vUv;
      void main() {
        // A soft haze: strongest in the middle of each face (so the frustum's edges never show),
        // fading in from the lens and out before the screen.
        float across = sin(fract(vUv.x * 4.0) * 3.14159);
        across *= across;
        float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        gl_FragColor = vec4(color * strength * across * along, 1.0);
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
}

function exitSignTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#0b3d1f";
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = "#7dffb0";
  ctx.font = "bold 58px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("EXIT", 128, 52);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The tier floor height at a distance from the screen. */
function floorAt(z: number) {
  let y = 0;
  for (const row of ROWS) if (z >= row.z - 0.6) y = row.floorY;
  return y;
}

export function buildAuditorium({
  maxAnisotropy,
  lowPower,
  environment,
  themeName,
}: {
  maxAnisotropy: number;
  lowPower: boolean;
  environment: Texture | null;
  themeName: ThemeName;
}): Auditorium {
  const theme = THEMES[themeName];
  const WARM_LED = theme.led;
  const colors = { idle: new Color(theme.seat), hover: new Color(theme.hover), selected: new Color(theme.selected) };
  RectAreaLightUniformsLib.init();
  const scene = new Scene();
  scene.background = new Color(ROOM_BG);
  scene.fog = new Fog(ROOM_BG, 26, 64);
  scene.environment = environment;

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const instanced: InstancedMesh[] = [];
  const g = <T extends BufferGeometry>(x: T) => (geometries.push(x), x);
  const m = <T extends Material>(x: T) => (materials.push(x), x);
  const t = <T extends Texture>(x: T) => {
    x.anisotropy = maxAnisotropy;
    textures.push(x);
    return x;
  };
  const inst = (x: InstancedMesh) => (instanced.push(x), x);
  const mat4 = new Matrix4();

  // ---------------------------------------------------------------- Materials
  const fabric = upholsteryMaps();
  const carpet = carpetMaps();
  const wood = woodMaps();
  [fabric.map, fabric.normalMap, carpet.map, carpet.normalMap, wood.map, wood.normalMap].forEach(t);

  const carpetMat = m(new MeshStandardMaterial({ map: carpet.map, normalMap: carpet.normalMap, roughness: 1 }));
  const woodMat = m(new MeshStandardMaterial({ color: theme.wood, map: wood.map, normalMap: wood.normalMap, roughness: 0.55 }));
  const feltMat = m(new MeshStandardMaterial({ color: 0x08080a, roughness: 1 }));
  const blackMat = m(new MeshStandardMaterial({ color: 0x050506, roughness: 1 }));
  const wallMat = m(new MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.9 }));
  const ceilingMat = m(new MeshStandardMaterial({ color: theme.ceiling, roughness: 1 }));
  // Fabric seats: a soft sheen at grazing angles is what makes fabric read as fabric.
  const upholsteryMat = m(
    new MeshPhysicalMaterial({
      color: 0xffffff,
      map: fabric.map,
      normalMap: fabric.normalMap,
      roughness: 0.88,
      sheen: 0.45,
      sheenRoughness: 0.5,
      sheenColor: new Color(theme.sheen),
    }),
  );
  const sideFabricMat = m(
    new MeshPhysicalMaterial({ color: theme.trim, map: fabric.map, normalMap: fabric.normalMap, roughness: 0.9, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new Color(0x6a6870) }),
  );
  const shellMat = m(new MeshPhysicalMaterial({ color: theme.trim, roughness: 0.48, clearcoat: 0.2, clearcoatRoughness: 0.6 }));
  const leatherMat = m(new MeshPhysicalMaterial({ color: 0x121215, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.7 }));
  const chromeMat = m(new MeshStandardMaterial({ color: 0xb8b8be, metalness: 1, roughness: 0.38 }));
  const ledMat = m(new MeshBasicMaterial({ color: WARM_LED.clone().multiplyScalar(4) }));
  const stepMat = m(new MeshBasicMaterial({ color: new Color(1, 0.62, 0.3).multiplyScalar(3.2) }));
  const downMat = m(new MeshBasicMaterial({ color: new Color(1, 0.86, 0.68).multiplyScalar(4) }));

  // ---------------------------------------------------------------- Lights
  const hemi = new HemisphereLight(0x8090b0, 0x120c0e, 0.25);
  scene.add(hemi);

  // The screen is the main light once the film plays: a soft area light across its face,
  // and a shadow-casting spot from the same place so seats shade the rows behind them.
  const screenArea = new RectAreaLight(0xffffff, 0, SCREEN.width, SCREEN.height);
  screenArea.position.set(0, SCREEN_CENTER_Y, 0.3);
  screenArea.lookAt(0, SCREEN_CENTER_Y, 10);
  scene.add(screenArea);
  const screenSpot = new SpotLight(0xffffff, 0, 0, 1.0, 1, 2);
  screenSpot.position.set(0, SCREEN_CENTER_Y, 1.4);
  screenSpot.target.position.set(0, 0.5, 14);
  screenSpot.castShadow = true;
  screenSpot.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  screenSpot.shadow.camera.near = 1;
  screenSpot.shadow.camera.far = 40;
  screenSpot.shadow.bias = -0.0003;
  screenSpot.shadow.normalBias = 0.025;
  screenSpot.shadow.radius = 4;
  scene.add(screenSpot, screenSpot.target);

  // Warm cove lights wash down the side walls (bright before the show, low during it).
  const washes = [-1, 1].map((side) => {
    const wash = new RectAreaLight(WARM_LED, 0, 0.4, BACK_WALL_Z - 1);
    wash.position.set(side * (ROOM_HALF_WIDTH - 0.25), PANEL_TOP + 0.25, BACK_WALL_Z / 2 + 0.5);
    wash.lookAt(side * (ROOM_HALF_WIDTH - 3), 2, BACK_WALL_Z / 2 + 0.5);
    scene.add(wash);
    return wash;
  });

  // Your seat, picked out by a soft pool of light from the ceiling.
  const seatSpot = new SpotLight(0xffd9a0, 0, 7, 0.32, 0.85, 2);
  scene.add(seatSpot, seatSpot.target);

  // ---------------------------------------------------------------- Floor and tiers
  const floor = new Mesh(g(worldUV(box(ROOM_HALF_WIDTH * 2, 0.02, BACK_WALL_Z + 1, 0, -0.01, (BACK_WALL_Z - 1) / 2), 1.6)), carpetMat);
  floor.receiveShadow = true;
  scene.add(floor);
  ROWS.forEach((row) => {
    if (row.floorY <= 0) return;
    const start = row.z - 0.6;
    const depth = row.index === ROWS.length - 1 ? BACK_WALL_Z - start : 1.2;
    const tier = new Mesh(g(worldUV(box(ROOM_HALF_WIDTH * 2, row.floorY, depth, 0, row.floorY / 2, start + depth / 2), 1.6)), carpetMat);
    tier.receiveShadow = true;
    scene.add(tier);
  });

  // Lit aisle steps: a warm strip under the nosing of every step, in both aisles.
  const aisleXs: number[] = [];
  {
    const s = ROWS[ROWS.length - 1].seats;
    s.forEach((seat, i) => {
      if (i > 0 && seat.x - s[i - 1].x > 0.9) aisleXs.push((seat.x + s[i - 1].x) / 2);
    });
  }
  const steps = inst(new InstancedMesh(g(new BoxGeometry(0.62, 0.018, 0.02)), stepMat, ROWS.length * aisleXs.length));
  let si = 0;
  ROWS.forEach((row) => {
    for (const x of aisleXs) steps.setMatrixAt(si++, mat4.makeTranslation(x, Math.max(0.03, row.floorY - 0.05), row.z - 0.611));
  });
  scene.add(steps);

  // ---------------------------------------------------------------- Walls
  // Vertical wood slats over black acoustic felt (the look of most new premium cinemas),
  // with a slim LED line in the wall every few metres and a cove light along the top.
  const slatGeos: BufferGeometry[] = [];
  const ledGeos: BufferGeometry[] = [];
  const slatW = 0.05, slatGap = 0.028, slatD = 0.035;
  for (const side of [-1, 1]) {
    const x = side * (ROOM_HALF_WIDTH - 0.05);
    let k = 0;
    for (let z = 1.9; z < BACK_WALL_Z - 0.2; z += slatW + slatGap, k++) {
      const bottom = floorAt(z) + 0.95;
      if (k % 40 === 20) {
        ledGeos.push(box(0.012, PANEL_TOP - bottom - 0.4, 0.018, side * (ROOM_HALF_WIDTH - 0.06), (PANEL_TOP + bottom) / 2, z + slatW / 2));
        continue;
      }
      slatGeos.push(worldUV(box(slatD, PANEL_TOP - bottom, slatW, x, (PANEL_TOP + bottom) / 2, z + slatW / 2), 1.4));
    }
    ledGeos.push(box(0.03, 0.03, BACK_WALL_Z - 2.2, side * (ROOM_HALF_WIDTH - 0.12), PANEL_TOP + 0.08, BACK_WALL_Z / 2 + 0.9));
    // Felt behind the slats, from the dado up.
    scene.add(new Mesh(g(box(0.02, PANEL_TOP, BACK_WALL_Z - 1.9, side * (ROOM_HALF_WIDTH - 0.015), PANEL_TOP / 2, (BACK_WALL_Z + 1.9) / 2)), feltMat));
  }
  for (let x = -ROOM_HALF_WIDTH + 0.2; x < ROOM_HALF_WIDTH - 0.2; x += slatW + slatGap) {
    if (Math.abs(x) < 0.9) continue; // the projection window
    const bottom = floorAt(BACK_WALL_Z) + 0.95;
    slatGeos.push(worldUV(box(slatW, PANEL_TOP - bottom, slatD, x + slatW / 2, (PANEL_TOP + bottom) / 2, BACK_WALL_Z - 0.05), 1.4));
  }
  const slats = new Mesh(g(mergeGeometries(slatGeos)), woodMat);
  slatGeos.forEach((x) => x.dispose());
  slats.receiveShadow = true;
  scene.add(slats);
  const reveals = new Mesh(g(mergeGeometries(ledGeos)), ledMat);
  ledGeos.forEach((x) => x.dispose());
  scene.add(reveals);

  for (const side of [-1, 1]) {
    scene.add(new Mesh(g(box(0.05, CEILING_Y, BACK_WALL_Z + 1, side * (ROOM_HALF_WIDTH + 0.025), CEILING_Y / 2, (BACK_WALL_Z - 1) / 2)), wallMat));
  }
  scene.add(new Mesh(g(box(ROOM_HALF_WIDTH * 2, CEILING_Y, 0.05, 0, CEILING_Y / 2, BACK_WALL_Z + 0.025)), wallMat));
  scene.add(new Mesh(g(box(ROOM_HALF_WIDTH * 2, 0.05, BACK_WALL_Z + 1, 0, CEILING_Y + 0.025, (BACK_WALL_Z - 1) / 2)), ceilingMat));

  // A starlit ceiling of fibre-optic points (Negm is Arabic for star), and a few downlights.
  const starCount = lowPower ? 900 : 1800;
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const starMats: PointsMaterial[] = [];
  for (const [size, share] of [[0.03, 0.8], [0.055, 0.2]] as const) {
    const pos: number[] = [];
    for (let i = 0; i < starCount * share; i++) pos.push((rand() * 2 - 1) * (ROOM_HALF_WIDTH - 0.3), CEILING_Y - 0.01, 1 + rand() * (BACK_WALL_Z - 1.5));
    const geo = g(new BufferGeometry());
    geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
    const starMat = m(new PointsMaterial({ color: theme.stars.clone().multiplyScalar(size > 0.04 ? 3 : 1.8), size, sizeAttenuation: true, depthWrite: false }));
    starMat.userData.base = starMat.color.clone();
    starMats.push(starMat);
    scene.add(new Points(geo, starMat));
  }
  const downlights = inst(new InstancedMesh(g(new CylinderGeometry(0.06, 0.06, 0.02, 16)), downMat, 12));
  let d = 0;
  for (const z of [5, 10.5, 16, 21.5]) {
    for (const x of [-5.4, 0, 5.4]) downlights.setMatrixAt(d++, mat4.makeTranslation(x, CEILING_Y - 0.01, z));
  }
  scene.add(downlights);

  // ---------------------------------------------------------------- Screen end
  // Black masking curves with the screen; a low black stage below with a warm edge light.
  const front = new Mesh(g(bend(new PlaneGeometry(17, CEILING_Y, 64, 1), -0.06)), blackMat);
  front.position.y = CEILING_Y / 2;
  scene.add(front);
  const stageTop = 0.72;
  // Unlit black: a lit floor right under the screen catches its glare at a glancing angle.
  const stageMat = m(new MeshBasicMaterial({ color: 0x020202 }));
  const stage = new Mesh(g(box(ROOM_HALF_WIDTH * 2, stageTop, 2.8, 0, stageTop / 2, 0.7)), stageMat);
  stage.receiveShadow = true;
  scene.add(stage);
  const edge = new Mesh(g(box(ROOM_HALF_WIDTH * 2, 0.012, 0.02, 0, stageTop - 0.03, 2.11)), ledMat);
  scene.add(edge);

  const screen = screenSurface();
  m(screen.material);
  const screenMesh = new Mesh(g(bend(new PlaneGeometry(SCREEN.width, SCREEN.height, 96, 1), 0)), screen.material);
  screenMesh.position.y = SCREEN_CENTER_Y;
  scene.add(screenMesh);

  // ---------------------------------------------------------------- Projection booth and beam
  const lensY = PANEL_TOP - 0.4;
  const windowMat = m(new MeshBasicMaterial({ color: new Color(1, 0.95, 0.88).multiplyScalar(0.25) }));
  const boothWindow = new Mesh(g(new PlaneGeometry(1.4, 0.55)), windowMat);
  boothWindow.position.set(0, lensY, BACK_WALL_Z - 0.09);
  boothWindow.rotation.y = Math.PI;
  scene.add(boothWindow);
  const lens = new Vector3(0, lensY, BACK_WALL_Z - 0.1);
  const screenMid = new Vector3(0, SCREEN_CENTER_Y, 0.2);
  const beamLength = lens.distanceTo(screenMid);
  // A four-sided frustum: the shape of a rectangular picture leaving the lens.
  const beamGeo = g(new CylinderGeometry(SCREEN.height * 0.72, 0.05, beamLength, 4, 1, true));
  beamGeo.rotateY(Math.PI / 4);
  beamGeo.scale(SCREEN.width / SCREEN.height, 1, 1);
  const beamMat = m(beamMaterial());
  const beam = new Mesh(beamGeo, beamMat);
  beam.position.copy(lens).add(screenMid).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), screenMid.clone().sub(lens).normalize()); // wide end at the screen
  beam.renderOrder = 2;
  scene.add(beam);

  // Dust drifting through the projector's light: points scattered inside the beam, swaying
  // slowly in the vertex shader, sparkling more near the lens where the light is brightest.
  const dustCount = lowPower ? 350 : 900;
  const dustPos: number[] = [];
  const dustSeed: number[] = [];
  let ds = 3;
  const dr = () => ((ds = (ds * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < dustCount; i++) {
    const along = Math.pow(dr(), 0.7) * 0.85 + 0.05; // 0 at the lens, 1 at the screen
    const centre = new Vector3().lerpVectors(lens, screenMid, along);
    const halfW = (SCREEN.width / 2) * along * 0.9, halfH = (SCREEN.height / 2) * along * 0.9;
    dustPos.push(centre.x + (dr() * 2 - 1) * halfW, centre.y + (dr() * 2 - 1) * halfH, centre.z);
    dustSeed.push(dr() * 100, along);
  }
  const dustGeo = g(new BufferGeometry());
  dustGeo.setAttribute("position", new Float32BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("seed", new Float32BufferAttribute(dustSeed, 2));
  const dustMat = m(
    new ShaderMaterial({
      uniforms: { time: { value: 0 }, color: { value: new Color(1, 0.95, 0.88) }, strength: { value: 0 }, scale: { value: 1 } },
      vertexShader: `
        attribute vec2 seed; uniform float time; uniform float scale; varying float vGlow;
        void main() {
          vec3 p = position;
          float t = time * 0.12 + seed.x;
          p += vec3(sin(t * 1.3) * 0.35, sin(t * 0.9 + 1.7) * 0.25 - mod(time * 0.02 + seed.x, 1.0) * 0.4, cos(t * 1.1) * 0.35);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          // Sparkle: each mote catches the light now and then.
          float twinkle = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(time * 2.0 + seed.x * 7.0), 6.0);
          vGlow = twinkle * (1.15 - seed.y);
          // scale = pixels per metre at 1 m; motes are about 1 cm across, never bigger than a few pixels.
          gl_PointSize = clamp(scale * 0.008 / -mv.z, 1.0, 3.5);
        }`,
      fragmentShader: `
        uniform vec3 color; uniform float strength; varying float vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(color * strength * vGlow * a, 1.0);
        }`,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  const dust = new Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 3;
  scene.add(dust);

  // ---------------------------------------------------------------- Exit signs
  const exitTex = t(exitSignTexture());
  const exitMat = m(new MeshBasicMaterial({ map: exitTex, color: new Color(1.5, 1.5, 1.5) }));
  for (const side of [-1, 1]) {
    const sign = new Mesh(g(new PlaneGeometry(0.6, 0.22)), exitMat);
    sign.position.set(side * (ROOM_HALF_WIDTH - 0.1), 2.4, 2.4);
    sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(sign);
  }

  // ---------------------------------------------------------------- Seats
  // A premium cinema seat, built the way they are upholstered: three plump vertical rolls
  // and a headrest roll on a padded back panel, a hard shell over the lower back, a deep
  // seat cushion, fabric side panels, and black armrests with a chrome-ringed cup holder.
  // Instance colours on the upholstery drive idle / hover / selected.
  const N = SEATS.length;
  const seatMesh = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.56, 0.17, 0.52, 5, 0.075)), upholsteryMat, N));
  const rollMesh = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.185, 0.58, 0.12, 5, 0.058)), upholsteryMat, N * 3));
  const headMesh = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.52, 0.14, 0.13, 5, 0.06)), upholsteryMat, N));
  const panelMesh = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.62, 0.8, 0.09, 4, 0.04)), upholsteryMat, N));
  const shellMesh = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.6, 0.44, 0.05, 3, 0.022)), shellMat, N));
  const baseMesh = inst(new InstancedMesh(g(new BoxGeometry(0.42, 0.34, 0.36)), blackMat, N));
  rollMesh.userData.perSeat = 3;

  const armSpots: Matrix4[] = [];
  const blockEnds: { seat: Seat; side: number; m: Matrix4 }[] = [];
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const one = new Vector3(1, 1, 1);
  const base = new Matrix4();
  const tmp = new Matrix4();
  const recline = new Matrix4().makeRotationFromEuler(new Euler(0.17, 0, 0)); // backs lean away from the screen
  const seatTilt = new Matrix4().makeRotationFromEuler(new Euler(0.06, 0, 0)); // front edge slightly raised
  const rollTurn = [new Matrix4().makeRotationY(-0.22), new Matrix4(), new Matrix4().makeRotationY(0.22)];
  SEATS.forEach((s, i) => {
    q.setFromAxisAngle(up, s.yaw);
    base.compose(new Vector3(s.x, s.y, s.z), q, one);
    seatMesh.setMatrixAt(i, tmp.copy(base).multiply(mat4.makeTranslation(0, 0.44, -0.07)).multiply(seatTilt));
    const backM = new Matrix4().copy(base).multiply(mat4.makeTranslation(0, 0.88, 0.26)).multiply(recline);
    panelMesh.setMatrixAt(i, tmp.copy(backM).multiply(mat4.makeTranslation(0, 0.02, 0.04)));
    shellMesh.setMatrixAt(i, tmp.copy(backM).multiply(mat4.makeTranslation(0, -0.2, 0.1)));
    [-1, 0, 1].forEach((k, j) => {
      // The side rolls sit a little forward and turn in, so the back wraps round you.
      rollMesh.setMatrixAt(i * 3 + j, tmp.copy(backM).multiply(mat4.makeTranslation(k * 0.185, -0.04, -0.045 - Math.abs(k) * 0.025)).multiply(rollTurn[j]));
    });
    headMesh.setMatrixAt(i, tmp.copy(backM).multiply(mat4.makeTranslation(0, 0.33, -0.04)));
    baseMesh.setMatrixAt(i, tmp.copy(base).multiply(mat4.makeTranslation(0, 0.17, 0)));
    armSpots.push(new Matrix4().copy(base).multiply(mat4.makeTranslation(0.335, 0, 0)));
    const prev = SEATS[i - 1];
    const next = SEATS[i + 1];
    if (!prev || prev.rowIndex !== s.rowIndex || s.x - prev.x > 0.9) {
      armSpots.push(new Matrix4().copy(base).multiply(mat4.makeTranslation(-0.335, 0, 0)));
      blockEnds.push({ seat: s, side: -1, m: new Matrix4().copy(base) });
    }
    if (!next || next.rowIndex !== s.rowIndex || next.x - s.x > 0.9) blockEnds.push({ seat: s, side: 1, m: new Matrix4().copy(base) });
    seatMesh.setColorAt(i, colors.idle);
    panelMesh.setColorAt(i, colors.idle);
    headMesh.setColorAt(i, colors.idle);
    for (let j = 0; j < 3; j++) rollMesh.setColorAt(i * 3 + j, colors.idle);
  });

  const A = armSpots.length;
  const armPanel = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.075, 0.6, 0.56, 3, 0.03)), sideFabricMat, A));
  const armPad = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.1, 0.05, 0.6, 4, 0.024)), leatherMat, A));
  const cupRing = inst(new InstancedMesh(g(new TorusGeometry(0.04, 0.006, 8, 28).rotateX(Math.PI / 2)), chromeMat, A));
  const cupWell = inst(new InstancedMesh(g(new CylinderGeometry(0.038, 0.034, 0.04, 20)), blackMat, A));
  armSpots.forEach((spot, i) => {
    armPanel.setMatrixAt(i, tmp.copy(spot).multiply(mat4.makeTranslation(0, 0.32, 0.03)));
    armPad.setMatrixAt(i, tmp.copy(spot).multiply(mat4.makeTranslation(0, 0.645, 0.01)));
    cupRing.setMatrixAt(i, tmp.copy(spot).multiply(mat4.makeTranslation(0, 0.673, -0.23)));
    cupWell.setMatrixAt(i, tmp.copy(spot).multiply(mat4.makeTranslation(0, 0.655, -0.23)));
  });

  for (const mesh of [seatMesh, rollMesh, headMesh, panelMesh, shellMesh, baseMesh, armPanel, armPad, cupRing]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  scene.add(cupWell);

  // Lit row letters on the aisle side of every row end, as in premium cinemas.
  {
    const c = document.createElement("canvas");
    c.width = 64 * ROWS.length;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#fff";
    ctx.font = "600 40px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ROWS.forEach((row, i) => ctx.fillText(row.letter, i * 64 + 32, 34));
    const tex = t(new CanvasTexture(c));
    tex.colorSpace = SRGBColorSpace;
    const plates: BufferGeometry[] = [];
    for (const end of blockEnds) {
      const plate = new PlaneGeometry(0.075, 0.075);
      const uv = plate.attributes.uv;
      const i = end.seat.rowIndex;
      for (let v = 0; v < uv.count; v++) uv.setX(v, (i + uv.getX(v)) / ROWS.length);
      plate.applyMatrix4(new Matrix4().makeRotationY((end.side * Math.PI) / 2));
      plate.applyMatrix4(new Matrix4().makeTranslation(end.side * 0.374, 0.5, -0.12));
      plate.applyMatrix4(end.m);
      plates.push(plate);
    }
    const plateMat = m(new MeshBasicMaterial({ map: tex, color: WARM_LED.clone().multiplyScalar(2.2) }));
    const letters = new Mesh(g(mergeGeometries(plates)), plateMat);
    plates.forEach((x) => x.dispose());
    scene.add(letters);
  }

  // ---------------------------------------------------------------- Show state
  const film = new Color(1, 0.95, 0.88);
  let show = 0;
  // Before the show the house lights are up; during the film the room is very dark:
  // the screen is the only real light, catching the edges of the seats, with just the amber
  // step lights, a whisper of the LED lines and the stars left on.
  let flicker = 1;
  const applyLights = () => {
    const house = 1 - show;
    hemi.intensity = 0.02 + 0.28 * house;
    scene.environmentIntensity = 0.03 + 0.29 * house;
    washes.forEach((w) => (w.intensity = 0.12 + 6.8 * house));
    ledMat.color.copy(WARM_LED).multiplyScalar(0.25 + 3.95 * house);
    downMat.color.setRGB(1, 0.86, 0.68).multiplyScalar(0.05 + 4.5 * house);
    for (const sm of starMats) sm.color.copy(sm.userData.base as Color).multiplyScalar(0.55 + 0.45 * house);
    screenArea.color.copy(film);
    screenSpot.color.copy(film);
    screenArea.intensity = 22 * show * flicker;
    screenSpot.intensity = 1100 * show * flicker;
    screen.material.uniforms.level.value = show;
    beamMat.uniforms.color.value.copy(film);
    beamMat.uniforms.strength.value = 0.05 * show * flicker;
    dustMat.uniforms.color.value.copy(film);
    dustMat.uniforms.strength.value = 0.6 * show;
    windowMat.color.copy(film).multiplyScalar(0.3 + 2.2 * show);
  };
  applyLights();

  return {
    scene,
    upholstery: [seatMesh, rollMesh, headMesh, panelMesh],
    colors,
    screen,
    setShow: (k) => {
      show = k;
      applyLights();
    },
    setFilmLight: (c) => {
      film.copy(c);
      applyLights();
    },
    update: (seconds, pixelsPerMetre) => {
      dustMat.uniforms.time.value = seconds;
      dustMat.uniforms.scale.value = pixelsPerMetre;
      // Projected light is never quite steady: a slow, uneven breathing as the picture changes.
      flicker = 1 + 0.05 * Math.sin(seconds * 1.7) * Math.sin(seconds * 0.63 + 1) + 0.02 * Math.sin(seconds * 9.1);
      applyLights();
    },
    highlightSeat: (seat) => {
      if (!seat) {
        seatSpot.intensity = 0;
        return;
      }
      seatSpot.position.set(seat.x, seat.y + 3.6, seat.z + 0.8);
      seatSpot.target.position.set(seat.x, seat.y + 0.6, seat.z);
      seatSpot.target.updateMatrixWorld();
      seatSpot.intensity = 30;
    },
    dispose: () => {
      geometries.forEach((x) => x.dispose());
      materials.forEach((x) => x.dispose());
      textures.forEach((x) => x.dispose());
      instanced.forEach((x) => x.dispose());
      const u = screen.material.uniforms;
      (u.mapA.value as Texture).dispose();
      (u.mapB.value as Texture).dispose();
      screenSpot.shadow.map?.dispose();
    },
  };
}
