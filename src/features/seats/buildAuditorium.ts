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
  Points,
  PointsMaterial,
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
import { ROWS, SCREEN, SCREEN_CENTER_Y, SEATS } from "./auditorium";
import { carpetTexture, glowTexture, velvetTexture, wallTexture } from "./textures";

export const ROOM_HALF_WIDTH = 11;
export const BACK_WALL_Z = ROWS[ROWS.length - 1].z + 3;
export const CEILING_Y = 11.5;

export const SEAT_COLORS = {
  idle: new Color(0x6a1830),
  hover: new Color(0xa8344f),
  selected: new Color(0xf2c14e),
};

const VELVET_BG = 0x120910;

export type Auditorium = {
  scene: Scene;
  /** Meshes whose instances are seats: picking and colouring use these. */
  upholstery: InstancedMesh[];
  screenMaterial: MeshBasicMaterial;
  screenLights: { area: RectAreaLight; spot: SpotLight };
  beam: Mesh;
  seatGlow: PointLight;
  dispose: () => void;
};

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

export function buildAuditorium({ maxAnisotropy, lowPower }: { maxAnisotropy: number; lowPower: boolean }): Auditorium {
  RectAreaLightUniformsLib.init();
  const scene = new Scene();
  scene.background = new Color(VELVET_BG);
  scene.fog = new Fog(VELVET_BG, 26, 70);

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const g = <T extends BufferGeometry>(x: T) => (geometries.push(x), x);
  const m = <T extends Material>(x: T) => (materials.push(x), x);
  const t = <T extends Texture>(x: T) => {
    x.anisotropy = maxAnisotropy;
    textures.push(x);
    return x;
  };

  // ---------------------------------------------------------------- Textures
  const carpet = t(carpetTexture());
  carpet.repeat.set(1, 1);
  const walls = t(wallTexture());
  walls.repeat.set(1, 1);
  const velvet = t(velvetTexture());
  const glow = t(glowTexture());

  // ---------------------------------------------------------------- Lights
  // Dim house lights; the screen does most of the work.
  scene.add(new HemisphereLight(0x9a6a7c, 0x120810, 0.38));

  // The screen glows: an area light for soft spill, and a shadow-casting spot from the
  // same place so seats throw soft shadows across the rows behind them.
  const area = new RectAreaLight(0xfff1dd, 4.5, SCREEN.width, SCREEN.height);
  area.position.set(0, SCREEN_CENTER_Y, 0.05);
  area.lookAt(0, SCREEN_CENTER_Y, 10);
  scene.add(area);

  const spot = new SpotLight(0xfff1dd, 240, 0, 1.05, 0.95, 2);
  spot.position.set(0, SCREEN_CENTER_Y, 0.9);
  spot.target.position.set(0, 0.5, 14);
  spot.castShadow = true;
  spot.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  spot.shadow.camera.near = 1;
  spot.shadow.camera.far = 40;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.03;
  scene.add(spot, spot.target);

  // Warm light from the projection booth picks out the backs of the seats you look over.
  const rim = new DirectionalLight(0xffc49a, 0.28);
  rim.position.set(0, 12, BACK_WALL_Z + 6);
  rim.target.position.set(0, 0, 8);
  scene.add(rim, rim.target);

  // A golden pool of light on the chosen seat.
  const seatGlow = new PointLight(0xf2c14e, 0, 3.2, 2);
  scene.add(seatGlow);

  // ---------------------------------------------------------------- Room
  const carpetMat = m(new MeshStandardMaterial({ map: carpet, roughness: 1, color: 0xffffff }));
  const wallMat = m(new MeshStandardMaterial({ map: walls, roughness: 0.95 }));
  const darkMat = m(new MeshStandardMaterial({ color: 0x0a0508, roughness: 1 }));

  const floor = new Mesh(g(worldUV(box(ROOM_HALF_WIDTH * 2, 0.02, BACK_WALL_Z, 0, -0.01, BACK_WALL_Z / 2), 2)), carpetMat);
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

  // A low stage under the screen.
  const stage = new Mesh(g(worldUV(box(ROOM_HALF_WIDTH * 2, 0.75, 1.6, 0, 0.375, 0.6), 2)), carpetMat);
  stage.receiveShadow = true;
  scene.add(stage);

  for (const side of [-1, 1]) {
    const wall = new Mesh(g(worldUV(box(0.1, CEILING_Y, BACK_WALL_Z, side * (ROOM_HALF_WIDTH + 0.05), CEILING_Y / 2, BACK_WALL_Z / 2), 3.6)), wallMat);
    wall.receiveShadow = true;
    scene.add(wall);
  }
  scene.add(new Mesh(g(worldUV(box(ROOM_HALF_WIDTH * 2, CEILING_Y, 0.1, 0, CEILING_Y / 2, BACK_WALL_Z + 0.05), 3.6)), wallMat));
  scene.add(new Mesh(g(box(ROOM_HALF_WIDTH * 2, CEILING_Y, 0.1, 0, CEILING_Y / 2, -0.4)), darkMat));
  scene.add(new Mesh(g(box(ROOM_HALF_WIDTH * 2, 0.1, BACK_WALL_Z, 0, CEILING_Y + 0.05, BACK_WALL_Z / 2)), darkMat));

  // A ceiling of small stars: Negm means star.
  const starCount = lowPower ? 380 : 700;
  const starPos: number[] = [];
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < starCount; i++) {
    starPos.push((rand() * 2 - 1) * (ROOM_HALF_WIDTH - 0.4), CEILING_Y - 0.02, 1.5 + rand() * (BACK_WALL_Z - 2));
  }
  const starGeo = g(new BufferGeometry());
  starGeo.setAttribute("position", new Float32BufferAttribute(starPos, 3));
  const stars = new Points(starGeo, m(new PointsMaterial({ color: new Color(1, 0.88, 0.66).multiplyScalar(2.4), size: 0.045, sizeAttenuation: true, depthWrite: false })));
  scene.add(stars);

  // ---------------------------------------------------------------- Screen
  const frame = new Mesh(g(new PlaneGeometry(SCREEN.width + 0.7, SCREEN.height + 0.7)), m(new MeshStandardMaterial({ color: 0x030203, roughness: 1 })));
  frame.position.set(0, SCREEN_CENTER_Y, -0.02);
  scene.add(frame);
  const screenMaterial = m(new MeshBasicMaterial({ color: 0x2a1d24 }));
  const screen = new Mesh(g(new PlaneGeometry(SCREEN.width, SCREEN.height)), screenMaterial);
  screen.position.set(0, SCREEN_CENTER_Y, 0);
  scene.add(screen);

  // Velvet curtains with deep folds, and a pelmet across the top.
  const curtainMat = m(
    new MeshPhysicalMaterial({ color: 0x6e1a30, map: velvet, roughness: 0.85, sheen: 1, sheenRoughness: 0.4, sheenColor: new Color(0xff7d98), side: DoubleSide }),
  );
  const fold = (geo: PlaneGeometry, depth: number, freq: number) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, Math.sin(x * freq) * depth + Math.sin(x * freq * 2.3 + 1) * depth * 0.35);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const curtainGeo = g(fold(new PlaneGeometry(3.6, CEILING_Y - 0.2, 96, 1), 0.16, 8.5));
  for (const side of [-1, 1]) {
    const curtain = new Mesh(curtainGeo, curtainMat);
    curtain.position.set(side * (SCREEN.width / 2 + 2.1), (CEILING_Y - 0.2) / 2 + 0.1, 0.3);
    curtain.castShadow = false;
    curtain.receiveShadow = true;
    scene.add(curtain);
  }
  const pelmet = new Mesh(g(fold(new PlaneGeometry(ROOM_HALF_WIDTH * 2, 1.6, 220, 1), 0.1, 7)), curtainMat);
  pelmet.position.set(0, CEILING_Y - 0.8, 0.45);
  scene.add(pelmet);

  // Marquee bulbs above the screen. Values above 1 make them glow through the bloom pass.
  const bulbCount = 36;
  const bulbs = new InstancedMesh(g(new CylinderGeometry(0.06, 0.06, 0.06, 12).rotateX(Math.PI / 2)), m(new MeshBasicMaterial({ color: new Color(0xffd27a).multiplyScalar(3) })), bulbCount);
  const mat4 = new Matrix4();
  for (let i = 0; i < bulbCount; i++) {
    const x = -SCREEN.width / 2 + (i / (bulbCount - 1)) * SCREEN.width;
    bulbs.setMatrixAt(i, mat4.makeTranslation(x, SCREEN.bottom + SCREEN.height + 0.6, 0.08));
  }
  scene.add(bulbs);

  // ---------------------------------------------------------------- Lamps, step lights, exits
  const lampMat = m(new MeshBasicMaterial({ color: new Color(0xffc583).multiplyScalar(2.2) }));
  const washMat = m(new MeshBasicMaterial({ map: glow, color: 0xff9f5a, transparent: true, opacity: 0.32, blending: AdditiveBlending, depthWrite: false }));
  const lampGeo = g(new CylinderGeometry(0.16, 0.12, 0.5, 20, 1, false, 0, Math.PI));
  const washGeo = g(new PlaneGeometry(2.6, 3.8));
  for (const side of [-1, 1]) {
    for (const z of [5, 10, 15, 20]) {
      const lamp = new Mesh(lampGeo, lampMat);
      lamp.position.set(side * (ROOM_HALF_WIDTH - 0.02), 4.2, z);
      lamp.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(lamp);
      const wash = new Mesh(washGeo, washMat);
      wash.position.set(side * (ROOM_HALF_WIDTH - 0.04), 4.6, z);
      wash.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(wash);
    }
  }

  const stepMat = m(new MeshBasicMaterial({ color: new Color(0xffc75a).multiplyScalar(2.5) }));
  const steps = new InstancedMesh(g(new BoxGeometry(0.6, 0.025, 0.03)), stepMat, ROWS.length * 2);
  ROWS.forEach((row, r) => {
    const s = row.seats;
    const gaps = s.map((seat, i) => (i > 0 && seat.x - s[i - 1].x > 0.9 ? i : -1)).filter((i) => i > 0);
    gaps.slice(0, 2).forEach((idx, k) => {
      const aisleX = (s[idx].x + s[idx - 1].x) / 2;
      steps.setMatrixAt(r * 2 + k, mat4.makeTranslation(aisleX, row.floorY + 0.02, row.z - 0.61));
    });
  });
  scene.add(steps);

  const exitTex = t(exitSignTexture());
  const exitMat = m(new MeshBasicMaterial({ map: exitTex, color: new Color(1.6, 1.6, 1.6) }));
  for (const side of [-1, 1]) {
    const sign = new Mesh(g(new PlaneGeometry(0.9, 0.34)), exitMat);
    sign.position.set(side * (ROOM_HALF_WIDTH - 0.06), 2.9, 3.2);
    sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(sign);
  }

  // The projector beam, from the booth to the screen (shown in the overview only).
  const booth = new Vector3(0, CEILING_Y - 2.4, BACK_WALL_Z - 0.2);
  const screenMid = new Vector3(0, SCREEN_CENTER_Y, 0);
  const beam = new Mesh(
    g(new CylinderGeometry(0.1, SCREEN.height * 0.5, booth.distanceTo(screenMid), 40, 1, true)),
    m(new MeshBasicMaterial({ color: 0xf7d98f, transparent: true, opacity: 0.028, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })),
  );
  beam.position.copy(booth).add(screenMid).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), booth.clone().sub(screenMid).normalize());
  beam.visible = false; // the overview camera sits in the booth, inside the beam; kept for wider shots

  // ---------------------------------------------------------------- Seats
  // Velvet upholstery (instance colours drive idle / hover / selected), dark side panels
  // and padded armrests. Seven instanced meshes draw all 154 seats.
  const velvetMat = m(
    new MeshPhysicalMaterial({ color: 0xffffff, map: velvet, roughness: 0.88, sheen: 0.55, sheenRoughness: 0.5, sheenColor: new Color(0xb85a72) }),
  );
  const panelMat = m(new MeshStandardMaterial({ color: 0x170a10, roughness: 0.5, metalness: 0.15 }));
  const armMat = m(new MeshStandardMaterial({ color: 0x241119, roughness: 0.38 }));

  const N = SEATS.length;
  const cushion = new InstancedMesh(g(new RoundedBoxGeometry(0.5, 0.16, 0.52, 3, 0.06)), velvetMat, N);
  const back = new InstancedMesh(g(new RoundedBoxGeometry(0.52, 0.76, 0.16, 3, 0.07)), velvetMat, N);
  const head = new InstancedMesh(g(new RoundedBoxGeometry(0.44, 0.28, 0.08, 3, 0.035)), velvetMat, N);
  const panels = new InstancedMesh(g(new RoundedBoxGeometry(0.06, 0.68, 0.58, 2, 0.025)), panelMat, N * 2);
  const arms = new InstancedMesh(g(new RoundedBoxGeometry(0.09, 0.05, 0.52, 2, 0.022)), armMat, N * 2);

  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const one = new Vector3(1, 1, 1);
  const base = new Matrix4();
  const tmp = new Matrix4();
  const recline = new Matrix4().makeRotationFromEuler(new Euler(0.2, 0, 0)); // backs lean away from the screen
  SEATS.forEach((s, i) => {
    q.setFromAxisAngle(up, s.yaw);
    base.compose(new Vector3(s.x, s.y, s.z), q, one);
    cushion.setMatrixAt(i, tmp.copy(base).multiply(mat4.makeTranslation(0, 0.47, -0.03)));
    const backM = new Matrix4().copy(base).multiply(mat4.makeTranslation(0, 0.9, 0.25)).multiply(recline);
    back.setMatrixAt(i, backM);
    head.setMatrixAt(i, tmp.copy(backM).multiply(mat4.makeTranslation(0, 0.2, -0.1)));
    [-1, 1].forEach((side, k) => {
      panels.setMatrixAt(i * 2 + k, tmp.copy(base).multiply(mat4.makeTranslation(side * 0.3, 0.34, 0.02)));
      arms.setMatrixAt(i * 2 + k, tmp.copy(base).multiply(mat4.makeTranslation(side * 0.3, 0.7, -0.01)));
    });
    cushion.setColorAt(i, SEAT_COLORS.idle);
    back.setColorAt(i, SEAT_COLORS.idle);
    head.setColorAt(i, SEAT_COLORS.idle);
  });
  for (const mesh of [cushion, back, head, panels, arms]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  return {
    scene,
    upholstery: [cushion, back, head],
    screenMaterial,
    screenLights: { area, spot },
    beam,
    seatGlow,
    dispose: () => {
      geometries.forEach((x) => x.dispose());
      materials.forEach((x) => x.dispose());
      textures.forEach((x) => x.dispose());
      screenMaterial.map?.dispose();
      [cushion, back, head, panels, arms, bulbs, steps].forEach((x) => x.dispose());
      spot.shadow.map?.dispose();
    },
  };
}
