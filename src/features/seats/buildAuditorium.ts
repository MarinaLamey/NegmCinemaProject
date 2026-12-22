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
  ExtrudeGeometry,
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
  Quaternion,
  RectAreaLight,
  Scene,
  ShaderMaterial,
  Shape,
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
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ROWS, SCREEN, SCREEN_CENTER_Y, SCREEN_RADIUS, SEATS, type Seat } from "./auditorium";
import { acousticMaps, carpetMaps, upholsteryMaps } from "./textures";

export const ROOM_HALF_WIDTH = 7.6;
export const BACK_WALL_Z = ROWS[ROWS.length - 1].z + 2.8;
export const CEILING_Y = 9.8;
const PANEL_TOP = 7.6;

export const SEAT_COLORS = {
  idle: new Color(0x7d0c17),
  hover: new Color(0xb8323f),
  selected: new Color(0xd9a43a),
};

const ROOM_BG = 0x040406;
const WARM_LED = new Color(1, 0.58, 0.28);

/** What the screen shows: two stills and a crossfade between them, faded up from the dark screen. */
export type ScreenSurface = {
  material: ShaderMaterial;
  /** Puts a picture in slot 0 or 1, cropped to fill the wide screen. */
  setStill: (slot: 0 | 1, tex: Texture) => void;
  /** 0 shows slot 0, 1 shows slot 1. */
  setMix: (k: number) => void;
};

export type Auditorium = {
  scene: Scene;
  /** Meshes whose instances are seats: picking and colouring use these. */
  upholstery: InstancedMesh[];
  screen: ScreenSurface;
  /** 0 = house lights up before the show, 1 = lights down and the film playing. */
  setShow: (k: number) => void;
  /** The colour of the film, which the screen throws onto the room. */
  setFilmLight: (c: Color) => void;
  /** A soft pool of light from the ceiling on the chosen seat (or none). */
  highlightSeat: (seat: Seat | null) => void;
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

/** A rounded rectangle, centred, optionally narrower at the top. */
function roundedRect(w: number, h: number, r: number, topInset = 0) {
  const s = new Shape();
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  const tx0 = x0 + topInset, tx1 = x1 - topInset;
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0);
  s.quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(tx1, y1 - r);
  s.quadraticCurveTo(tx1, y1, tx1 - r, y1);
  s.lineTo(tx0 + r, y1);
  s.quadraticCurveTo(tx0, y1, tx0, y1 - r);
  s.lineTo(x0, y0 + r);
  s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}

/**
 * A padded cushion: a rounded outline extruded with a deep, soft bevel, then welded so
 * it shades smoothly all round (no hard CG edges), with fabric UVs projected from the front.
 */
function cushion(w: number, h: number, r: number, depth: number, pad: number, topInset = 0) {
  const raw = new ExtrudeGeometry(roundedRect(w, h, r, topInset), {
    depth,
    bevelEnabled: true,
    bevelThickness: pad,
    bevelSize: pad * 0.85,
    bevelSegments: 7,
    curveSegments: 10,
  });
  raw.translate(0, 0, -depth / 2);
  raw.deleteAttribute("normal");
  raw.deleteAttribute("uv");
  const geo = mergeVertices(raw, 1e-4);
  raw.dispose();
  const p = geo.attributes.position;
  const uv: number[] = [];
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 4, p.getY(i) * 4 + p.getZ(i) * 4);
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return geo;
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
    },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform sampler2D mapA; uniform sampler2D mapB; uniform vec4 cropA; uniform vec4 cropB;
      uniform float mixAB; uniform float level; varying vec2 vUv;
      void main() {
        vec3 a = texture2D(mapA, vUv * cropA.xy + cropA.zw).rgb;
        vec3 b = texture2D(mapB, vUv * cropB.xy + cropB.zw).rgb;
        vec3 film = mix(a, b, mixAB) * 1.25;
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
}: {
  maxAnisotropy: number;
  lowPower: boolean;
  environment: Texture | null;
}): Auditorium {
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
  const acoustic = acousticMaps();
  [fabric.map, fabric.normalMap, carpet.map, carpet.normalMap, acoustic.map, acoustic.normalMap].forEach(t);

  const carpetMat = m(new MeshStandardMaterial({ map: carpet.map, normalMap: carpet.normalMap, roughness: 1 }));
  const acousticMat = m(new MeshStandardMaterial({ map: acoustic.map, normalMap: acoustic.normalMap, roughness: 0.95 }));
  const blackMat = m(new MeshStandardMaterial({ color: 0x050506, roughness: 1 }));
  const wallMat = m(new MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.9 }));
  const ceilingMat = m(new MeshStandardMaterial({ color: 0x070709, roughness: 1 }));
  // Fabric seats: a soft sheen at grazing angles is what makes fabric read as fabric.
  const upholsteryMat = m(
    new MeshPhysicalMaterial({
      color: 0xffffff,
      map: fabric.map,
      normalMap: fabric.normalMap,
      roughness: 0.88,
      sheen: 0.45,
      sheenRoughness: 0.5,
      sheenColor: new Color(0xa8353f),
    }),
  );
  const sideFabricMat = m(
    new MeshPhysicalMaterial({ color: 0x1c1b20, map: fabric.map, normalMap: fabric.normalMap, roughness: 0.9, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new Color(0x6a6870) }),
  );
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
  // Acoustic fabric panels with real depth and dark reveals between them, a slim warm
  // LED in every third reveal, and a cove light along the top.
  const panelGeos: BufferGeometry[] = [];
  const revealGeos: BufferGeometry[] = [];
  const panelW = 1.18, gap = 0.05;
  for (const side of [-1, 1]) {
    const x = side * (ROOM_HALF_WIDTH - 0.04);
    let k = 0;
    for (let z = 1.9; z + panelW < BACK_WALL_Z - 0.2; z += panelW + gap, k++) {
      const bottom = floorAt(z + panelW) + 0.9;
      panelGeos.push(worldUV(box(0.08, PANEL_TOP - bottom, panelW, x, (PANEL_TOP + bottom) / 2, z + panelW / 2), 0.9));
      if (k % 3 === 2) revealGeos.push(box(0.03, PANEL_TOP - bottom - 0.3, 0.018, side * (ROOM_HALF_WIDTH - 0.06), (PANEL_TOP + bottom) / 2, z + panelW + gap / 2));
    }
    panelGeos.push(worldUV(box(0.08, 0.06, BACK_WALL_Z - 2, x, PANEL_TOP + 0.03, BACK_WALL_Z / 2 + 0.9), 0.9));
    revealGeos.push(box(0.03, 0.03, BACK_WALL_Z - 2.2, side * (ROOM_HALF_WIDTH - 0.12), PANEL_TOP + 0.08, BACK_WALL_Z / 2 + 0.9));
  }
  // Back wall panels, either side of the projection window.
  for (let x = -ROOM_HALF_WIDTH + 0.3; x + panelW < ROOM_HALF_WIDTH - 0.2; x += panelW + gap) {
    const bottom = floorAt(BACK_WALL_Z) + 0.9;
    panelGeos.push(worldUV(box(panelW, PANEL_TOP - bottom, 0.08, x + panelW / 2, (PANEL_TOP + bottom) / 2, BACK_WALL_Z - 0.04), 0.9));
  }
  const panels = new Mesh(g(mergeGeometries(panelGeos)), acousticMat);
  panelGeos.forEach((x) => x.dispose());
  panels.receiveShadow = true;
  scene.add(panels);
  const reveals = new Mesh(g(mergeGeometries(revealGeos)), ledMat);
  revealGeos.forEach((x) => x.dispose());
  scene.add(reveals);

  for (const side of [-1, 1]) {
    scene.add(new Mesh(g(box(0.05, CEILING_Y, BACK_WALL_Z + 1, side * (ROOM_HALF_WIDTH + 0.025), CEILING_Y / 2, (BACK_WALL_Z - 1) / 2)), wallMat));
  }
  scene.add(new Mesh(g(box(ROOM_HALF_WIDTH * 2, CEILING_Y, 0.05, 0, CEILING_Y / 2, BACK_WALL_Z + 0.025)), wallMat));
  scene.add(new Mesh(g(box(ROOM_HALF_WIDTH * 2, 0.05, BACK_WALL_Z + 1, 0, CEILING_Y + 0.025, (BACK_WALL_Z - 1) / 2)), ceilingMat));

  // Small recessed downlights in the black ceiling.
  const downlights = inst(new InstancedMesh(g(new CylinderGeometry(0.06, 0.06, 0.02, 16)), downMat, 24));
  let d = 0;
  for (const z of [4, 7.5, 11, 14.5, 18, 21.5]) {
    for (const x of [-5.4, -1.8, 1.8, 5.4]) downlights.setMatrixAt(d++, mat4.makeTranslation(x, CEILING_Y - 0.01, z));
  }
  scene.add(downlights);

  // ---------------------------------------------------------------- Screen end
  // Black masking curves with the screen; a low black stage below with a warm edge light.
  const front = new Mesh(g(bend(new PlaneGeometry(17, CEILING_Y, 64, 1), -0.06)), blackMat);
  front.position.y = CEILING_Y / 2;
  scene.add(front);
  const stageTop = 0.9;
  const stage = new Mesh(g(box(ROOM_HALF_WIDTH * 2, stageTop, 3.2, 0, stageTop / 2, 0.9)), blackMat);
  stage.receiveShadow = true;
  scene.add(stage);
  const edge = new Mesh(g(box(ROOM_HALF_WIDTH * 2, 0.012, 0.02, 0, stageTop - 0.03, 2.51)), ledMat);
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
  // A premium cinema seat: a deep padded back that wraps a little round you, a separate
  // headrest pillow, a sloped seat cushion, padded side panels, and black armrests with a
  // chrome-ringed cup holder. Instance colours on the upholstery drive idle / hover / selected.
  const backGeo = g(cushion(0.5, 0.56, 0.12, 0.06, 0.07, 0.035));
  {
    const p = backGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      // Wings come forwards at the sides; the lower back bulges a little for lumbar support.
      p.setZ(i, p.getZ(i) - 0.07 * (x / 0.3) ** 2 - 0.025 * Math.exp(-(((y + 0.1) / 0.14) ** 2)));
    }
    backGeo.computeVertexNormals();
  }
  const headGeo = g(cushion(0.36, 0.1, 0.05, 0.03, 0.055));
  headGeo.computeVertexNormals();
  const seatGeo = g(cushion(0.46, 0.44, 0.1, 0.05, 0.06));
  seatGeo.rotateX(-Math.PI / 2);
  seatGeo.computeVertexNormals();

  const N = SEATS.length;
  const seatMesh = inst(new InstancedMesh(seatGeo, upholsteryMat, N));
  const backMesh = inst(new InstancedMesh(backGeo, upholsteryMat, N));
  const headMesh = inst(new InstancedMesh(headGeo, upholsteryMat, N));
  const baseMesh = inst(new InstancedMesh(g(new BoxGeometry(0.42, 0.34, 0.36)), blackMat, N));

  const armSpots: Matrix4[] = [];
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const one = new Vector3(1, 1, 1);
  const base = new Matrix4();
  const tmp = new Matrix4();
  const recline = new Matrix4().makeRotationFromEuler(new Euler(0.17, 0, 0)); // backs lean away from the screen
  const seatTilt = new Matrix4().makeRotationFromEuler(new Euler(0.06, 0, 0)); // front edge slightly raised
  SEATS.forEach((s, i) => {
    q.setFromAxisAngle(up, s.yaw);
    base.compose(new Vector3(s.x, s.y, s.z), q, one);
    seatMesh.setMatrixAt(i, tmp.copy(base).multiply(mat4.makeTranslation(0, 0.43, -0.07)).multiply(seatTilt));
    const backM = new Matrix4().copy(base).multiply(mat4.makeTranslation(0, 0.86, 0.25)).multiply(recline);
    backMesh.setMatrixAt(i, backM);
    headMesh.setMatrixAt(i, tmp.copy(backM).multiply(mat4.makeTranslation(0, 0.29, -0.075)));
    baseMesh.setMatrixAt(i, tmp.copy(base).multiply(mat4.makeTranslation(0, 0.17, 0)));
    armSpots.push(new Matrix4().copy(base).multiply(mat4.makeTranslation(0.335, 0, 0)));
    const prev = SEATS[i - 1];
    if (!prev || prev.rowIndex !== s.rowIndex || s.x - prev.x > 0.9) {
      armSpots.push(new Matrix4().copy(base).multiply(mat4.makeTranslation(-0.335, 0, 0)));
    }
    for (const mesh of [seatMesh, backMesh, headMesh]) mesh.setColorAt(i, SEAT_COLORS.idle);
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

  for (const mesh of [seatMesh, backMesh, headMesh, baseMesh, armPanel, armPad, cupRing]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  scene.add(cupWell);

  // ---------------------------------------------------------------- Show state
  const film = new Color(1, 0.95, 0.88);
  let show = 0;
  const applyLights = () => {
    const house = 1 - show;
    hemi.intensity = 0.1 + 0.17 * house;
    scene.environmentIntensity = 0.1 + 0.2 * house;
    washes.forEach((w) => (w.intensity = 1.6 + 4.6 * house));
    ledMat.color.copy(WARM_LED).multiplyScalar(1.2 + 3 * house);
    downMat.color.setRGB(1, 0.86, 0.68).multiplyScalar(1 + 3.5 * house);
    screenArea.color.copy(film);
    screenSpot.color.copy(film);
    screenArea.intensity = 16 * show;
    screenSpot.intensity = 900 * show;
    screen.material.uniforms.level.value = show;
    beamMat.uniforms.color.value.copy(film);
    beamMat.uniforms.strength.value = 0.035 * show;
    windowMat.color.copy(film).multiplyScalar(0.3 + 2.2 * show);
  };
  applyLights();

  return {
    scene,
    upholstery: [seatMesh, backMesh, headMesh],
    screen,
    setShow: (k) => {
      show = k;
      applyLights();
    },
    setFilmLight: (c) => {
      film.copy(c);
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
