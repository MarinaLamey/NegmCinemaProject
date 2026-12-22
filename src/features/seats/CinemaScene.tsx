import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  Color,
  HalfFloatType,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Texture,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FilmPass } from "three/examples/jsm/postprocessing/FilmPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ROWS, SCREEN_CENTER_Y, SEATS, eyePosition } from "./auditorium";
import { BACK_WALL_Z, buildAuditorium, type ThemeName } from "./buildAuditorium";
import { averageColor } from "./textures";

export type ViewMode = "overview" | "seat";

type Props = {
  /** Stills from the film, best first. They play on the screen, crossfading. */
  stills: string[];
  /** The room's colour scheme; read once, when the scene is built. */
  theme: ThemeName;
  selectedId: string | null;
  mode: ViewMode;
  reducedMotion: boolean;
  onPick: (seatId: string) => void;
  onReady: (ok: boolean) => void;
};

type Api = {
  setSelected: (id: string | null) => void;
  setMode: (mode: ViewMode, instant?: boolean) => void;
  setStills: (urls: string[]) => void;
};

/** Darkens the corners like a lens, multiplying (never washing out) the image. */
const Vignette = {
  uniforms: { tDiffuse: { value: null }, strength: { value: 0.5 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = 1.0 - smoothstep(0.38, 0.95, length(d * vec2(1.1, 1.0))) * strength;
      gl_FragColor = vec4(c.rgb * v, c.a);
    }`,
};

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const STILL_SECONDS = 9;
const CROSSFADE_MS = 2200;

/**
 * The 3D auditorium. Rendering pipeline: scene (soft shadows, area light from the screen,
 * a soft studio reflection environment) → ambient occlusion → bloom for light sources →
 * vignette → fine film grain → filmic tone mapping.
 * Before the show the house lights are up; when the film's first still has loaded they dim,
 * the film fades up on the screen, and stills from it crossfade as if it were playing,
 * lighting the room in their colours.
 * Frames are drawn only when something changes, so a still view costs nothing.
 */
export function CinemaScene({ stills, theme, selectedId, mode, reducedMotion, onPick, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const latest = useRef({ onPick, onReady, reducedMotion, mode, theme });

  useEffect(() => {
    latest.current = { onPick, onReady, reducedMotion, mode, theme };
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    } catch {
      latest.current.onReady(false);
      return;
    }
    const lowPower = Math.min(window.innerWidth, window.innerHeight) < 700 || (navigator.hardwareConcurrency ?? 8) <= 4;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap; // softened per light with shadow.radius
    Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%", touchAction: "none" });
    el.appendChild(renderer.domElement);

    // A soft studio environment, so leather, chrome and fabric sheen have something to reflect.
    const pmrem = new PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    const room = buildAuditorium({ maxAnisotropy: renderer.capabilities.getMaxAnisotropy(), lowPower, environment, themeName: latest.current.theme });
    const { scene, upholstery, screen, colors } = room;
    const perSeat = (mesh: { userData: { perSeat?: number } }) => mesh.userData.perSeat ?? 1;
    const camera = new PerspectiveCamera(45, 1, 0.1, 200);

    // ---- Post-processing, in HDR with multisampling.
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: lowPower ? 2 : 4 });
    const composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    // Ambient occlusion: the soft contact shadows where seats meet the floor and each other.
    // It is what makes the room read as real rather than rendered; skipped on low-power devices.
    if (!lowPower) {
      const gtao = new GTAOPass(scene, camera, 1, 1);
      gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.6, thickness: 1.2, scale: 1.25, samples: 12 });
      gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 10 });
      composer.addPass(gtao);
    }
    // Only true light sources (LED strips, step lights, downlights, the booth) are brighter than 1, so only they glow.
    composer.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.45, 0.55, 0.9));
    composer.addPass(new ShaderPass(Vignette));
    composer.addPass(new FilmPass(0.07, false));
    composer.addPass(new OutputPass());

    // ---- Render on demand
    let dirty = true;
    const invalidate = () => {
      dirty = true;
    };

    // ---- Camera: an overview from the back, or the view from a seat.
    const camPos = new Vector3();
    const camTarget = new Vector3();
    let camFov = 45;
    const look = { yaw: 0, pitch: 0 };
    let tween: { from: [Vector3, Vector3, number]; to: [Vector3, Vector3, number]; start: number; duration: number; lift: number } | null = null;
    let selected: string | null = null;
    let mode: ViewMode = latest.current.mode;

    const aspect = () => el.clientWidth / Math.max(1, el.clientHeight);
    /** Vertical field of view that shows `across` degrees side to side, within limits. */
    const fovFor = (across: number, min: number, max: number) =>
      Math.min(max, Math.max(min, (2 * Math.atan(Math.tan((across * Math.PI) / 360) / aspect()) * 180) / Math.PI));
    const backRow = ROWS[ROWS.length - 1];
    const goalFor = (m: ViewMode): [Vector3, Vector3, number] => {
      const seat = selected ? SEATS.find((s) => s.id === selected) : null;
      if (m === "seat" && seat) {
        const eye = eyePosition(seat);
        // About 80° across, like a comfortable human field of view; taller on narrow screens.
        return [new Vector3(eye.x, eye.y, eye.z), new Vector3(0, SCREEN_CENTER_Y, 0), fovFor(80, 42, 78)];
      }
      // Standing behind the back row, looking over the seats to the screen.
      // Narrow stages (phones) step up a little so more rows show and stay tappable.
      if (aspect() < 1.3) {
        return [new Vector3(0, backRow.floorY + 3.2, BACK_WALL_Z - 2.6), new Vector3(0, 1.9, 7), fovFor(70, 50, 64)];
      }
      return [new Vector3(0, backRow.floorY + 2.5, BACK_WALL_Z - 0.7), new Vector3(0, SCREEN_CENTER_Y - 1.4, 0), fovFor(72, 38, 60)];
    };

    const moveCamera = (m: ViewMode, instant: boolean) => {
      mode = m;
      // The pool of light marks your seat from afar; from the seat itself it would only light your lap.
      room.highlightSeat(m === "overview" && selected ? SEATS.find((s) => s.id === selected) ?? null : null);
      look.yaw = 0;
      look.pitch = 0;
      const to = goalFor(m);
      // Already there (e.g. the same view asked for twice): no flight, so the camera doesn't bob.
      const there = camPos.distanceTo(to[0]) < 0.01 && camTarget.distanceTo(to[1]) < 0.01;
      if (instant || there || latest.current.reducedMotion) {
        camPos.copy(to[0]);
        camTarget.copy(to[1]);
        camFov = to[2];
        tween = null;
      } else {
        tween = { from: [camPos.clone(), camTarget.clone(), camFov], to, start: performance.now(), duration: 1800, lift: 1.2 };
      }
      invalidate();
    };

    const applyCamera = () => {
      camera.position.copy(camPos);
      camera.fov = camFov;
      camera.aspect = aspect();
      camera.updateProjectionMatrix();
      if (mode === "seat" && (look.yaw || look.pitch)) {
        const dir = camTarget.clone().sub(camPos);
        dir.applyAxisAngle(new Vector3(0, 1, 0), look.yaw);
        const right = new Vector3().crossVectors(dir, new Vector3(0, 1, 0)).normalize();
        dir.applyAxisAngle(right, look.pitch);
        camera.lookAt(camPos.clone().add(dir));
      } else {
        camera.lookAt(camTarget);
      }
    };

    // ---- Seat colours
    let hovered = -1;
    const paint = () => {
      SEATS.forEach((s, i) => {
        const c = s.id === selected ? colors.selected : i === hovered ? colors.hover : colors.idle;
        upholstery.forEach((mesh) => {
          const k = perSeat(mesh);
          for (let j = 0; j < k; j++) mesh.setColorAt(i * k + j, c);
        });
      });
      upholstery.forEach((mesh) => (mesh.instanceColor!.needsUpdate = true));
      room.highlightSeat(mode === "overview" && selected ? SEATS.find((s) => s.id === selected) ?? null : null);
      invalidate();
    };

    // ---- Picking
    const raycaster = new Raycaster();
    const ndc = new Vector2();
    const pick = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(upholstery, false)[0];
      return hit?.instanceId === undefined ? -1 : Math.floor(hit.instanceId / perSeat(hit.object));
    };

    let down: { x: number; y: number; yaw: number; pitch: number } | null = null;
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, yaw: look.yaw, pitch: look.pitch };
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (down && mode === "seat") {
        // Drag to look around from your seat.
        look.yaw = Math.max(-0.7, Math.min(0.7, down.yaw + (e.clientX - down.x) * 0.004));
        look.pitch = Math.max(-0.35, Math.min(0.35, down.pitch + (e.clientY - down.y) * 0.003));
        invalidate();
        return;
      }
      if (e.pointerType !== "mouse") return;
      const i = pick(e);
      if (i !== hovered) {
        hovered = i;
        renderer.domElement.style.cursor = i >= 0 ? "pointer" : mode === "seat" ? "grab" : "default";
        paint();
      }
    };
    const onUp = (e: PointerEvent) => {
      const moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) : 99;
      down = null;
      if (moved < 6) {
        const i = pick(e);
        if (i >= 0) latest.current.onPick(SEATS[i].id);
      }
    };
    const onLeave = () => {
      if (hovered !== -1) {
        hovered = -1;
        paint();
      }
    };
    const canvas = renderer.domElement;
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointerleave", onLeave);

    // ---- Size
    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
      const goal = goalFor(mode);
      if (!tween) {
        camPos.copy(goal[0]);
        camTarget.copy(goal[1]);
        camFov = goal[2];
      } else {
        tween.to = goal;
      }
      invalidate();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    // ---- The show: house lights dim, the film fades up, and its stills play in turn
    const loader = new TextureLoader();
    loader.setCrossOrigin("anonymous");
    let urls: string[] = [];
    let generation = 0;
    let show = 0;
    let showTween: { start: number; duration: number } | null = null;
    const tints: [Color, Color] = [new Color(0xfff1dd), new Color(0xfff1dd)];
    let front: 0 | 1 = 0; // the slot on screen
    let nextIndex = 1;
    let fade: { start: number } | null = null;
    let nextReady = false;
    let cycleTimer = 0;
    const filmLight = new Color();

    const applyFilmLight = (k: number) => {
      // The room takes the film's colour, softened towards warm white.
      filmLight.copy(tints[front]).lerp(tints[front === 0 ? 1 : 0], k).lerp(new Color(0xfff4e6), 0.4);
      room.setFilmLight(filmLight);
    };

    const loadInto = (slot: 0 | 1, url: string, done: () => void) => {
      const gen = generation;
      loader.load(url, (tex: Texture) => {
        if (gen !== generation) return tex.dispose();
        tex.colorSpace = SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); // stays sharp from side seats
        screen.setStill(slot, tex);
        tints[slot] = averageColor(tex.image as CanvasImageSource);
        done();
      });
    };

    const scheduleNext = () => {
      window.clearTimeout(cycleTimer);
      if (urls.length < 2 || latest.current.reducedMotion) return;
      const back: 0 | 1 = front === 0 ? 1 : 0;
      nextReady = false;
      loadInto(back, urls[nextIndex % urls.length], () => {
        nextReady = true;
      });
      cycleTimer = window.setTimeout(function tryFade() {
        if (document.hidden || !nextReady) {
          cycleTimer = window.setTimeout(tryFade, 1000);
          return;
        }
        fade = { start: performance.now() };
        invalidate();
      }, STILL_SECONDS * 1000);
    };

    const setStills = (next: string[]) => {
      if (next.join("|") === urls.join("|")) return;
      urls = next;
      generation++;
      window.clearTimeout(cycleTimer);
      fade = null;
      front = 0;
      screen.setMix(0);
      nextIndex = 1;
      if (!urls.length) return;
      loadInto(0, urls[0], () => {
        applyFilmLight(0);
        if (latest.current.reducedMotion) {
          show = 1;
          room.setShow(1);
        } else if (show < 1 && !showTween) {
          showTween = { start: performance.now() + 700, duration: 3200 };
        }
        invalidate();
        scheduleNext();
      });
    };

    // ---- Loop
    let raf = 0;
    const frameLoop = (now: number) => {
      raf = requestAnimationFrame(frameLoop);
      if (tween) {
        const t = Math.max(0, Math.min(1, (now - tween.start) / tween.duration));
        const k = easeInOutCubic(t);
        // Lift the path so the camera glides over the rows rather than through them.
        camPos.lerpVectors(tween.from[0], tween.to[0], k);
        camPos.y += Math.sin(Math.PI * k) * tween.lift;
        camTarget.lerpVectors(tween.from[1], tween.to[1], k);
        camFov = tween.from[2] + (tween.to[2] - tween.from[2]) * k;
        if (t >= 1) tween = null;
        dirty = true;
      }
      if (showTween) {
        const t = Math.max(0, Math.min(1, (now - showTween.start) / showTween.duration));
        show = easeInOutCubic(t);
        room.setShow(show);
        if (t >= 1) showTween = null;
        dirty = true;
      }
      if (fade) {
        const t = Math.min(1, (now - fade.start) / CROSSFADE_MS);
        const k = easeInOutCubic(t);
        screen.setMix(front === 0 ? k : 1 - k);
        applyFilmLight(k);
        if (t >= 1) {
          fade = null;
          front = front === 0 ? 1 : 0;
          nextIndex++;
          scheduleNext();
        }
        dirty = true;
      }
      if (!dirty) return;
      dirty = false;
      applyCamera();
      composer.render();
    };

    api.current = {
      setSelected: (id) => {
        selected = id;
        paint();
      },
      setMode: (m, instant) => moveCamera(m, Boolean(instant)),
      setStills,
    };

    resize();
    moveCamera(latest.current.mode, true);
    // The opening shot: from high above the front rows, the camera glides back over the
    // seats to the back of the room while the house lights go down.
    if (latest.current.mode === "overview" && !latest.current.reducedMotion) {
      tween = {
        from: [new Vector3(0, 7.2, 6.5), new Vector3(0, SCREEN_CENTER_Y - 0.4, 0), camFov + 8],
        to: [camPos.clone(), camTarget.clone(), camFov],
        start: performance.now() + 250,
        duration: 5200,
        lift: 0,
      };
      camPos.copy(tween.from[0]);
      camTarget.copy(tween.from[1]);
      camFov = tween.from[2];
    }
    raf = requestAnimationFrame(frameLoop);
    latest.current.onReady(true);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(cycleTimer);
      generation++;
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      composer.dispose();
      target.dispose();
      room.dispose();
      environment.dispose();
      renderer.dispose();
      canvas.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => {
    api.current?.setStills(stills);
  }, [stills]);

  useEffect(() => {
    api.current?.setSelected(selectedId);
    api.current?.setMode(mode);
  }, [selectedId, mode]);

  return <div ref={host} className="size-full" />;
}
