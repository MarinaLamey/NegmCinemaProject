import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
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
  PointLight,
  Quaternion,
  RectAreaLight,
  Scene,
  SpotLight,
  SRGBColorSpace,
  Vector3,
  type Material,
  type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { ROWS, SCREEN, SCREEN_CENTER_Y, SCREEN_RADIUS, SEATS } from "./auditorium";
import { carpetTexture, curtainTexture, velvetTexture, wallTexture } from "./textures";

export const ROOM_HALF_WIDTH = 7.6;
export const BACK_WALL_Z = ROWS[ROWS.length - 1].z + 2.8;
export const CEILING_Y = 9.8;

export const SEAT_COLORS = {
  idle: new Color(0xa8121e),
  hover: new Color(0xd8404d),
  selected: new Color(0xf2c14e),
};

/** The pink-red glow of the lit curtain, which lights the room before the film starts. */
export const CURTAIN_LIGHT = new Color(0xff3550);

const ROOM_BG = 0x05070d;
const CURTAIN_PLEATS = 26; // per half
const CURTAIN_SEGMENTS = 180; // per half

export type Auditorium = {
  scene: Scene;
  /** Meshes whose instances are seats: picking and colouring use these. */
  upholstery: InstancedMesh[];
  screenMaterial: MeshBasicMaterial;
  screenLights: { area: RectAreaLight; spot: SpotLight };
  seatGlow: PointLight;
  /** 0 = curtain closed across the screen, 1 = drawn back to the sides. */
  setCurtain: (k: number) => void;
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

/**
 * Sets UVs from world position, so a texture keeps the same scale across many
 * differently sized boxes (the carpet runs on across every tier without stretching).
 */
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

/** A box placed in world space (geometry itself is moved, so worldUV sees real coordinates). */
function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new BoxGeometry(w, h, d).translate(x, y, z);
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

/** White at the bottom fading to nothing at the top: the glow the uplights throw up the curtain. */
function upwardFadeTexture() {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function buildAuditorium({ maxAnisotropy, lowPower }: { maxAnisotropy: number; lowPower: boolean }): Auditorium {
  RectAreaLightUniformsLib.init();
  const scene = new Scene();
  scene.background = new Color(ROOM_BG);
  scene.fog = new Fog(ROOM_BG, 24, 60);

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

  // ---------------------------------------------------------------- Textures
  const carpet = t(carpetTexture());
  carpet.repeat.set(1, 1);
  const walls = t(wallTexture());
  walls.repeat.set(1, 1);
  const velvet = t(velvetTexture());
  velvet.repeat.set(2, 2);
  const curtainTex = t(curtainTexture());
  const fade = t(upwardFadeTexture());

  // ---------------------------------------------------------------- Lights
  // A dark room: navy from above, near-black below. The screen (or the lit curtain) does the rest.
  scene.add(new HemisphereLight(0x33456e, 0x16060a, 0.5));

  // The screen glows: an area light for soft spill, and a shadow-casting spot from the
  // same place so seats throw soft shadows across the rows behind them. Before the film
  // starts they glow pink-red, like the lit curtain.
  const area = new RectAreaLight(CURTAIN_LIGHT, 2.2, SCREEN.width, SCREEN.height);
  area.position.set(0, SCREEN_CENTER_Y, 0.4);
  area.lookAt(0, SCREEN_CENTER_Y, 10);
  scene.add(area);

  const spot = new SpotLight(CURTAIN_LIGHT, 90, 0, 1.0, 0.95, 2);
  spot.position.set(0, SCREEN_CENTER_Y, 1.2);
  spot.target.position.set(0, 0.5, 14);
  spot.castShadow = true;
  spot.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  spot.shadow.camera.near = 1;
  spot.shadow.camera.far = 40;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.03;
  scene.add(spot, spot.target);

  // Soft warm light from the ceiling behind you, catching the tops of the seat backs.
  const top = new DirectionalLight(0xffd9cc, 1.25);
  top.position.set(0, 18, BACK_WALL_Z + 6);
  top.target.position.set(0, 0, 8);
  scene.add(top, top.target);

  // A golden pool of light on the chosen seat.
  const seatGlow = new PointLight(0xf2c14e, 0, 3.2, 2);
  scene.add(seatGlow);

  // ---------------------------------------------------------------- Room
  const carpetMat = m(new MeshStandardMaterial({ map: carpet, roughness: 1 }));
  const wallMat = m(new MeshStandardMaterial({ map: walls, roughness: 0.95 }));
  const blackMat = m(new MeshStandardMaterial({ color: 0x050608, roughness: 1 }));
  const ceilingMat = m(new MeshStandardMaterial({ color: 0x1d2a48, roughness: 0.95 }));

  const floor = new Mesh(g(worldUV(box(ROOM_HALF_WIDTH * 2, 0.02, BACK_WALL_Z + 1, 0, -0.01, (BACK_WALL_Z - 1) / 2), 2)), carpetMat);
  floor.receiveShadow = true;
  scene.add(floor);

  // Stadium tiers, one per row, carpeted continuously.
  ROWS.forEach((row) => {
    if (row.floorY <= 0) return;
    const start = row.z - 0.6;
    const depth = row.index === ROWS.length - 1 ? BACK_WALL_Z - start : 1.2;
    const tier = new Mesh(g(worldUV(box(ROOM_HALF_WIDTH * 2, row.floorY, depth, 0, row.floorY / 2, start + depth / 2), 2)), carpetMat);
    tier.receiveShadow = true;
    tier.castShadow = true;
    scene.add(tier);
  });

  // A low black stage under the screen, following its curve.
  const stageTop = 0.95;
  const stage = new Mesh(g(box(ROOM_HALF_WIDTH * 2, stageTop, 3, 0, stageTop / 2, 1)), blackMat);
  stage.receiveShadow = true;
  scene.add(stage);

  for (const side of [-1, 1]) {
    const wall = new Mesh(g(worldUV(box(0.1, CEILING_Y, BACK_WALL_Z + 1, side * (ROOM_HALF_WIDTH + 0.05), CEILING_Y / 2, (BACK_WALL_Z - 1) / 2), 3.6)), wallMat);
    wall.receiveShadow = true;
    scene.add(wall);
  }
  scene.add(new Mesh(g(worldUV(box(ROOM_HALF_WIDTH * 2, CEILING_Y, 0.1, 0, CEILING_Y / 2, BACK_WALL_Z + 0.05), 3.6)), wallMat));
  scene.add(new Mesh(g(box(ROOM_HALF_WIDTH * 2, 0.1, BACK_WALL_Z + 1, 0, CEILING_Y + 0.05, (BACK_WALL_Z - 1) / 2)), ceilingMat));
  // The front wall is black and curves with the screen, so its edges meet the side walls.
  const front = new Mesh(g(bend(new PlaneGeometry(17, CEILING_Y, 64, 1), -0.08)), blackMat);
  front.position.y = CEILING_Y / 2;
  scene.add(front);

  // Small downlights in the ceiling (and a nod to the name: Negm means star).
  const downlights = inst(new InstancedMesh(g(new CylinderGeometry(0.09, 0.09, 0.03, 16)), m(new MeshBasicMaterial({ color: new Color(1, 0.86, 0.66).multiplyScalar(5) })), 21));
  let d = 0;
  for (const z of [3, 6.5, 10, 13.5, 17, 20.5, 23.5]) {
    for (const x of [-4.6, 0, 4.6]) downlights.setMatrixAt(d++, mat4.makeTranslation(x, CEILING_Y - 0.02, z - 1));
  }
  scene.add(downlights);

  // ---------------------------------------------------------------- Screen
  const frame = new Mesh(g(bend(new PlaneGeometry(SCREEN.width + 0.5, SCREEN.height + 0.5, 64, 1), -0.03)), m(new MeshBasicMaterial({ color: 0x020203 })));
  frame.position.y = SCREEN_CENTER_Y;
  scene.add(frame);
  const screenMaterial = m(new MeshBasicMaterial({ color: 0x0b0b10 }));
  const screen = new Mesh(g(bend(new PlaneGeometry(SCREEN.width, SCREEN.height, 64, 1), 0)), screenMaterial);
  screen.position.y = SCREEN_CENTER_Y;
  scene.add(screen);

  // ---------------------------------------------------------------- Curtain
  // Two halves of a pleated curtain hang just in front of the screen, lit from below.
  // Drawing it back squeezes each half towards its wall: the pleats crowd together and
  // deepen, as real fabric does. The vertices are moved on the CPU (a few hundred of them).
  const curtainArc = (SCREEN.width + 0.9) / 2; // per half
  const hem = stageTop + 0.08;
  const curtainTop = SCREEN.bottom + SCREEN.height + 1.1;
  const curtainMat = m(new MeshBasicMaterial({ map: curtainTex, color: new Color(1.35, 1.35, 1.35), side: DoubleSide }));
  const halves = [-1, 1].map((side) => {
    const geo = g(new PlaneGeometry(1, 1, CURTAIN_SEGMENTS, 1));
    const uv = geo.attributes.uv;
    // u counts pleats from the wall inwards, so the texture repeats once per pleat.
    for (let i = 0; i < uv.count; i++) {
      const col = i % (CURTAIN_SEGMENTS + 1);
      const u = side < 0 ? col / CURTAIN_SEGMENTS : 1 - col / CURTAIN_SEGMENTS;
      uv.setX(i, u * CURTAIN_PLEATS);
    }
    const mesh = new Mesh(geo, curtainMat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { side, geo };
  });

  // The uplights along the hem, and the soft glow they throw up the fabric.
  const lampCount = 30;
  const lamps = inst(new InstancedMesh(g(new BoxGeometry(0.16, 0.05, 0.1)), m(new MeshBasicMaterial({ color: new Color(1, 0.42, 0.52).multiplyScalar(5) })), lampCount));
  for (let i = 0; i < lampCount; i++) {
    const [x, z] = onCurve(-curtainArc + ((i + 0.5) / lampCount) * curtainArc * 2, 0.9);
    lamps.setMatrixAt(i, mat4.makeTranslation(x, stageTop + 0.03, z));
  }
  scene.add(lamps);
  const glowMat = m(new MeshBasicMaterial({ map: fade, color: 0xff4d6a, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }));
  const glow = new Mesh(g(bend(new PlaneGeometry(curtainArc * 2, 2.4, 64, 1), 0.75)), glowMat);
  glow.position.y = stageTop + 1.2;
  scene.add(glow);

  const setCurtain = (k: number) => {
    const gathered = curtainArc * (1 - 0.86 * k);
    const depth = 0.07 + 0.2 * k;
    for (const { side, geo } of halves) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const col = i % (CURTAIN_SEGMENTS + 1);
        const fromWall = side < 0 ? col / CURTAIN_SEGMENTS : 1 - col / CURTAIN_SEGMENTS; // 0 at the wall
        const arc = side * (curtainArc - gathered * fromWall);
        const fold = Math.cos(fromWall * CURTAIN_PLEATS * Math.PI * 2) * depth;
        const [x, z] = onCurve(arc, 0.42 + depth + fold);
        p.setXYZ(i, x, i <= CURTAIN_SEGMENTS ? curtainTop : hem, z);
      }
      p.needsUpdate = true;
    }
    // The glow across the bottom of the film fades as the curtain opens, and the
    // gathered fabric at the sides falls a little out of the uplights.
    glowMat.opacity = 0.5 * (1 - 0.94 * k);
    curtainMat.color.setScalar(1.35 - 0.6 * k);
  };
  setCurtain(0);

  // ---------------------------------------------------------------- Exit signs
  const exitTex = t(exitSignTexture());
  const exitMat = m(new MeshBasicMaterial({ map: exitTex, color: new Color(1.6, 1.6, 1.6) }));
  for (const side of [-1, 1]) {
    const sign = new Mesh(g(new PlaneGeometry(0.7, 0.26)), exitMat);
    sign.position.set(side * (ROOM_HALF_WIDTH - 0.06), 2.3, 3.4);
    sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(sign);
  }

  // ---------------------------------------------------------------- Seats
  // Plush red velvet: a deep cushion, a tall rounded back that wraps a little round you,
  // and padded arms between seats. Instance colours drive idle / hover / selected.
  const velvetMat = m(
    new MeshPhysicalMaterial({
      color: 0xffffff,
      map: velvet,
      bumpMap: velvet,
      bumpScale: 0.5,
      roughness: 0.92,
      sheen: 1,
      sheenRoughness: 0.32,
      sheenColor: new Color(0xff8a96),
    }),
  );
  const armMat = m(
    new MeshPhysicalMaterial({ color: 0x4a060d, map: velvet, roughness: 0.9, sheen: 0.8, sheenRoughness: 0.35, sheenColor: new Color(0xc8404f) }),
  );

  // The back: rounded shoulders at the top, and sides that curve forwards.
  const backGeo = g(new RoundedBoxGeometry(0.62, 0.82, 0.26, 5, 0.12));
  {
    const p = backGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const up = Math.max(0, (y + 0.41) / 0.82 - 0.62) / 0.38;
      p.setX(i, x * (1 - 0.3 * up * up));
      p.setZ(i, z - 0.07 * (x / 0.31) ** 2);
    }
  }

  const N = SEATS.length;
  const cushion = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.58, 0.2, 0.54, 4, 0.08)), velvetMat, N));
  const back = inst(new InstancedMesh(backGeo, velvetMat, N));
  // One arm between each pair of neighbours, plus one at the outer end of each block.
  const armSpots: Matrix4[] = [];
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const one = new Vector3(1, 1, 1);
  const base = new Matrix4();
  const tmp = new Matrix4();
  const recline = new Matrix4().makeRotationFromEuler(new Euler(0.16, 0, 0)); // backs lean away from the screen
  SEATS.forEach((s, i) => {
    q.setFromAxisAngle(up, s.yaw);
    base.compose(new Vector3(s.x, s.y, s.z), q, one);
    cushion.setMatrixAt(i, tmp.copy(base).multiply(mat4.makeTranslation(0, 0.45, -0.06)));
    back.setMatrixAt(i, tmp.copy(base).multiply(mat4.makeTranslation(0, 0.86, 0.27)).multiply(recline));
    armSpots.push(new Matrix4().copy(base).multiply(mat4.makeTranslation(0.335, 0.33, 0.04)));
    const prev = SEATS[i - 1];
    if (!prev || prev.rowIndex !== s.rowIndex || s.x - prev.x > 0.9) {
      armSpots.push(new Matrix4().copy(base).multiply(mat4.makeTranslation(-0.335, 0.33, 0.04)));
    }
    cushion.setColorAt(i, SEAT_COLORS.idle);
    back.setColorAt(i, SEAT_COLORS.idle);
  });
  const arms = inst(new InstancedMesh(g(new RoundedBoxGeometry(0.1, 0.62, 0.62, 3, 0.045)), armMat, armSpots.length));
  armSpots.forEach((a, i) => arms.setMatrixAt(i, a));
  for (const mesh of [cushion, back, arms]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  return {
    scene,
    upholstery: [cushion, back],
    screenMaterial,
    screenLights: { area, spot },
    seatGlow,
    setCurtain,
    dispose: () => {
      geometries.forEach((x) => x.dispose());
      materials.forEach((x) => x.dispose());
      textures.forEach((x) => x.dispose());
      screenMaterial.map?.dispose();
      instanced.forEach((x) => x.dispose());
      spot.shadow.map?.dispose();
    },
  };
}
