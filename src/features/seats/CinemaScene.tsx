import { useEffect, useRef } from "react";
import {
  Color,
  HalfFloatType,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Raycaster,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FilmPass } from "three/examples/jsm/postprocessing/FilmPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ROWS, SCREEN, SCREEN_CENTER_Y, SEATS, eyePosition } from "./auditorium";
import { BACK_WALL_Z, buildAuditorium, CURTAIN_LIGHT, SEAT_COLORS } from "./buildAuditorium";
import { averageColor } from "./textures";

export type ViewMode = "overview" | "seat";

type Props = {
  backdropUrl: string | null;
  selectedId: string | null;
  mode: ViewMode;
  reducedMotion: boolean;
  onPick: (seatId: string) => void;
  onReady: (ok: boolean) => void;
};

type Api = {
  setSelected: (id: string | null) => void;
  setMode: (mode: ViewMode, instant?: boolean) => void;
  setBackdrop: (url: string | null) => void;
};

/** Darkens the corners like a lens, multiplying (never washing out) the image. */
const Vignette = {
  uniforms: { tDiffuse: { value: null }, strength: { value: 0.55 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = 1.0 - smoothstep(0.35, 0.95, length(d * vec2(1.15, 1.0))) * strength;
      gl_FragColor = vec4(c.rgb * v, c.a);
    }`,
};

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * The 3D auditorium. Rendering pipeline: scene (soft shadows, area light from the screen)
 * → bloom for every light source → vignette → fine film grain → tone mapping.
 * The curtain is closed and lit pink-red until the film's picture has loaded, then it
 * draws back and the room takes on the film's colour.
 * Frames are drawn only when something changes, so an idle view costs nothing.
 */
export function CinemaScene({ backdropUrl, selectedId, mode, reducedMotion, onPick, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const latest = useRef({ onPick, onReady, reducedMotion, mode });

  useEffect(() => {
    latest.current = { onPick, onReady, reducedMotion, mode };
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
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%", touchAction: "none" });
    el.appendChild(renderer.domElement);

    const room = buildAuditorium({ maxAnisotropy: renderer.capabilities.getMaxAnisotropy(), lowPower });
    const { scene, upholstery, screenMaterial, screenLights, seatGlow, setCurtain } = room;
    const camera = new PerspectiveCamera(45, 1, 0.1, 200);

    // ---- Post-processing, in HDR with 4x multisampling.
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: lowPower ? 2 : 4 });
    const composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    // Only true light sources (downlights, the curtain's uplights, exit signs) are brighter than 1, so only they glow.
    const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.7, 0.5, 1.0);
    composer.addPass(bloom);
    composer.addPass(new ShaderPass(Vignette));
    composer.addPass(new FilmPass(0.14, false));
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
    let tween: { from: [Vector3, Vector3, number]; to: [Vector3, Vector3, number]; start: number; duration: number } | null = null;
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
      // The gold pool marks your seat from afar; from the seat itself it would light the row ahead.
      seatGlow.visible = m === "overview";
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
        tween = { from: [camPos.clone(), camTarget.clone(), camFov], to, start: performance.now(), duration: 1800 };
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

    // ---- Seat colours and the golden glow on the chosen seat
    let hovered = -1;
    const paint = () => {
      SEATS.forEach((s, i) => {
        const c = s.id === selected ? SEAT_COLORS.selected : i === hovered ? SEAT_COLORS.hover : SEAT_COLORS.idle;
        upholstery.forEach((mesh) => mesh.setColorAt(i, c));
      });
      upholstery.forEach((mesh) => (mesh.instanceColor!.needsUpdate = true));
      const seat = selected ? SEATS.find((s) => s.id === selected) : null;
      if (seat) {
        seatGlow.position.set(seat.x, seat.y + 1.9, seat.z + 0.2);
        seatGlow.intensity = 5;
      } else {
        seatGlow.intensity = 0;
      }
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
      return hit?.instanceId ?? -1;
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

    // ---- The curtain, and the light in the room: pink-red while it's closed, the film's colour once open
    const filmLight = new Color(0xfff1dd);
    let curtain = 0;
    let curtainTween: { start: number; duration: number } | null = null;
    const applyCurtain = (k: number) => {
      curtain = k;
      setCurtain(k);
      screenLights.area.color.copy(CURTAIN_LIGHT).lerp(filmLight, k);
      screenLights.spot.color.copy(screenLights.area.color);
      screenLights.area.intensity = 2.2 + 2.3 * k;
      screenLights.spot.intensity = 90 + 150 * k;
    };
    applyCurtain(0);
    const openCurtain = () => {
      if (curtain >= 1 || curtainTween) return;
      if (latest.current.reducedMotion) applyCurtain(1);
      else curtainTween = { start: performance.now() + 500, duration: 3200 };
      invalidate();
    };

    // ---- The picture on the screen, and the light it throws on the room
    const loader = new TextureLoader();
    loader.setCrossOrigin("anonymous");
    let currentUrl: string | null = null;
    const setBackdrop = (url: string | null) => {
      if (url === currentUrl) return;
      currentUrl = url;
      if (!url) return;
      loader.load(url, (tex) => {
        if (url !== currentUrl) return tex.dispose();
        tex.colorSpace = SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); // stays sharp from side seats
        // The screen is wide scope (2.39:1); crop the 16:9 picture to fill it, keeping a little more of the top.
        const img = tex.image as { width: number; height: number };
        const fill = Math.min(1, img.width / img.height / (SCREEN.width / SCREEN.height));
        tex.repeat.set(1, fill);
        tex.offset.set(0, (1 - fill) * 0.6);
        screenMaterial.map?.dispose();
        screenMaterial.map = tex;
        screenMaterial.color.setScalar(1.35); // the screen is the brightest thing in the room
        screenMaterial.needsUpdate = true;
        // The room takes on the colour of the film.
        filmLight.copy(averageColor(tex.image as CanvasImageSource).lerp(new Color(0xfff4e6), 0.45));
        applyCurtain(curtain);
        openCurtain();
        invalidate();
      });
    };

    // ---- Loop
    let raf = 0;
    const frameLoop = (now: number) => {
      raf = requestAnimationFrame(frameLoop);
      if (tween) {
        const t = Math.min(1, (now - tween.start) / tween.duration);
        const k = easeInOutCubic(t);
        // Lift the path so the camera glides over the rows rather than through them.
        camPos.lerpVectors(tween.from[0], tween.to[0], k);
        camPos.y += Math.sin(Math.PI * k) * 1.2;
        camTarget.lerpVectors(tween.from[1], tween.to[1], k);
        camFov = tween.from[2] + (tween.to[2] - tween.from[2]) * k;
        if (t >= 1) tween = null;
        dirty = true;
      }
      if (curtainTween) {
        const t = Math.max(0, Math.min(1, (now - curtainTween.start) / curtainTween.duration));
        applyCurtain(easeInOutCubic(t));
        if (t >= 1) curtainTween = null;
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
      setBackdrop,
    };

    resize();
    moveCamera(latest.current.mode, true);
    raf = requestAnimationFrame(frameLoop);
    latest.current.onReady(true);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      composer.dispose();
      target.dispose();
      room.dispose();
      renderer.dispose();
      canvas.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => {
    api.current?.setBackdrop(backdropUrl);
  }, [backdropUrl]);

  useEffect(() => {
    api.current?.setSelected(selectedId);
    api.current?.setMode(mode);
  }, [selectedId, mode]);

  return <div ref={host} className="size-full" />;
}
