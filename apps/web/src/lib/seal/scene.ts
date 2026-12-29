import {
  BoxGeometry,
  Color,
  DataTexture,
  Euler,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  NearestFilter,
  PerspectiveCamera,
  Quaternion,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { DIGEST_BITS, digestToBits } from "./digest";
import { buildSealGeometry, CUBE_COUNT, CUBE_SCALE } from "./layouts";
import { fragmentShader, vertexShader } from "./shaders";
import { CHAPTERS, chapterFor, LAST_CHAPTER, LAYOUT } from "./timeline";

/**
 * The homepage seal: one fixed canvas behind the page. The scene follows
 * two DOM stages (the hero figure and the pinned pipeline figure), so CSS
 * owns the layout and this file only reads rectangles.
 *
 * Loaded with a dynamic import; nothing here may be imported statically by
 * a page, or three.js lands in the first bundle.
 */
export interface SealScene {
  setDigest: (hex: string) => void;
  /** Re-reads the palette from the CSS custom properties. */
  refreshColors: () => void;
  /** Pointer position in viewport pixels, or null once it has left. */
  point: (at: { x: number; y: number } | null) => void;
  pulse: (at?: { x: number; y: number }) => void;
  drag: (deltaX: number) => void;
  dispose: () => void;
}

interface SealSceneOptions {
  canvas: HTMLCanvasElement;
  heroStage: HTMLElement;
  storyStage: HTMLElement;
  story: HTMLElement;
  digest: string;
}

const FIELD_OF_VIEW = 26;
const CAMERA_DISTANCE = 12;
/** The homepage column (`max-w-6xl`), which the dust stays out of. */
const CONTENT_WIDTH = 1152;
const MAX_PIXEL_RATIO = 1.75;

/** Resting pose (pitch, yaw) and size per layout, indexed by `LAYOUT`. */
const POSES: readonly { pitch: number; yaw: number; size: number }[] = [
  { pitch: 0.66, yaw: 0.78, size: 0.88 },
  { pitch: -0.12, yaw: -0.5, size: 0.9 },
  { pitch: -0.2, yaw: 0.42, size: 0.98 },
  { pitch: 0.42, yaw: -0.55, size: 0.98 },
  { pitch: 0.1, yaw: -0.42, size: 0.92 },
  { pitch: 0, yaw: 0, size: 1 },
];

/** Frame-rate independent damping. */
const damp = (from: number, to: number, rate: number, dt: number): number =>
  to + (from - to) * Math.exp(-rate * dt);

export const createSealScene = ({
  canvas,
  heroStage,
  storyStage,
  story,
  digest,
}: SealSceneOptions): SealScene => {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 60);
  camera.position.z = CAMERA_DISTANCE;

  // Geometry -----------------------------------------------------------
  const box = new BoxGeometry(1, 1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = box.index;
  geometry.setAttribute("position", box.getAttribute("position"));
  geometry.setAttribute("normal", box.getAttribute("normal"));
  geometry.setAttribute("uv", box.getAttribute("uv"));
  geometry.instanceCount = CUBE_COUNT;
  const { targets, seeds } = buildSealGeometry();
  ["aDigest", "aSheet", "aSignature", "aChain", "aEnvelope", "aField"].forEach((name, i) =>
    geometry.setAttribute(name, new InstancedBufferAttribute(targets[i], 4)),
  );
  geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 2));

  // Digest bits: r is the pillar height, g the heat of a recent flip ----
  const texels = new Uint8Array(DIGEST_BITS * 4);
  const bits = new DataTexture(texels, 16, 16, RGBAFormat, UnsignedByteType);
  bits.minFilter = NearestFilter;
  bits.magFilter = NearestFilter;
  const heights = new Float32Array(DIGEST_BITS);
  const heat = new Float32Array(DIGEST_BITS);
  const delays = new Float32Array(DIGEST_BITS);
  let goal = digestToBits(digest);
  let bitsMoving = true;

  const uniforms = {
    uFrom: { value: 0 },
    uTo: { value: 1 },
    uMix: { value: 0 },
    uFromMatrix: { value: new Matrix4() },
    uToMatrix: { value: new Matrix4() },
    uScales: { value: CUBE_SCALE.map((s) => new Vector3(...s)) },
    uBits: { value: bits },
    uHalfView: { value: new Vector2(1, 1) },
    uContentHalf: { value: 1 },
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uVelocity: { value: 0 },
    uPointer: { value: new Vector3() },
    uRadius: { value: 1 },
    uPulse: { value: new Vector3(0, 0, 9) },
    uIntro: { value: 0 },
    uPaper: { value: new Color() },
    uPrimary: { value: new Color() },
    uAccent: { value: new Color() },
    uShadow: { value: new Color() },
    uBackground: { value: new Color() },
  };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // Size ---------------------------------------------------------------
  let width = 1;
  let height = 1;
  let unitsPerPixel = 1;
  let dirty = true;
  const resize = () => {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const viewHeight = 2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * CAMERA_DISTANCE;
    unitsPerPixel = viewHeight / height;
    uniforms.uHalfView.value.set((width * unitsPerPixel) / 2, viewHeight / 2);
    uniforms.uContentHalf.value = (Math.min(width, CONTENT_WIDTH) / 2) * unitsPerPixel;
    dirty = true;
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const toWorld = (x: number, y: number): [number, number] => [
    (x - width / 2) * unitsPerPixel,
    (height / 2 - y) * unitsPerPixel,
  ];

  const refreshColors = () => {
    const css = getComputedStyle(document.documentElement);
    // The shader writes display values straight out, so skip the
    // sRGB-to-linear conversion three applies by default.
    const read = (color: Color, name: string) =>
      color.setStyle(css.getPropertyValue(name).trim(), LinearSRGBColorSpace);
    const dark = document.documentElement.classList.contains("dark");
    read(uniforms.uPrimary.value, "--primary");
    read(uniforms.uAccent.value, "--accent");
    read(uniforms.uBackground.value, "--background");
    read(uniforms.uPaper.value, dark ? "--muted" : "--surface-elevated");
    read(uniforms.uShadow.value, "--foreground");
    if (dark) {
      uniforms.uPaper.value.lerp(uniforms.uBackground.value, 0.55);
      uniforms.uShadow.value.copy(uniforms.uBackground.value);
    } else {
      uniforms.uShadow.value.lerp(uniforms.uBackground.value, 0.45);
    }
    dirty = true;
  };
  refreshColors();

  // Pose of one chapter, written into `out` -----------------------------
  const euler = new Euler();
  const quaternion = new Quaternion();
  const position = new Vector3();
  const scale = new Vector3();
  let spin = 0;
  let spinVelocity = 0;
  let nudge = 0;
  const tilt = new Vector2();

  const poseChapter = (chapter: number, hero: DOMRect, stage: DOMRect, time: number, out: Matrix4) => {
    const layout = CHAPTERS[chapter];
    const rect = chapter === 0 ? hero : stage;
    const pose = POSES[layout];
    const [x, y] = toWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const radius = (Math.min(rect.width, rect.height * 1.25) / 2) * unitsPerPixel * pose.size;
    // The digest is a turntable; flat shapes sway so they stay readable.
    const yaw =
      layout === LAYOUT.digest ? pose.yaw + spin : pose.yaw + Math.sin(time * 0.5) * 0.12 + nudge;
    euler.set(pose.pitch + tilt.y * 0.16, yaw + tilt.x * 0.2, 0, "XYZ");
    out.compose(position.set(x, y, 0), quaternion.setFromEuler(euler), scale.setScalar(radius));
    return radius;
  };

  const updateBits = (dt: number) => {
    bitsMoving = false;
    for (let i = 0; i < DIGEST_BITS; i++) {
      if (delays[i] > 0) {
        delays[i] -= dt;
        bitsMoving = true;
        if (delays[i] <= 0) heat[i] = 1;
      } else {
        heights[i] = damp(heights[i], goal[i], 7, dt);
        heat[i] = damp(heat[i], 0, 1.6, dt);
        if (Math.abs(heights[i] - goal[i]) > 0.002 || heat[i] > 0.004) bitsMoving = true;
      }
      texels[i * 4] = Math.round(heights[i] * 255);
      texels[i * 4 + 1] = Math.round(heat[i] * 255);
    }
    bits.needsUpdate = true;
  };

  // Loop ---------------------------------------------------------------
  const pointer = { x: 0, y: 0, active: false };
  let chapter = -1;
  let lastScroll = window.scrollY;
  let last = performance.now();
  let frame = 0;

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const time = uniforms.uTime.value + dt;

    // All layout reads, once per frame and before any write.
    const heroRect = heroStage.getBoundingClientRect();
    const stageRect = storyStage.getBoundingClientRect();
    const storyRect = story.getBoundingClientRect();
    const scroll = window.scrollY;

    const target = chapterFor(heroRect, storyRect, height);
    // Anchor jumps skip the chapters in between instead of replaying them.
    if (chapter < 0 || Math.abs(target - chapter) > 1.6) {
      chapter = chapter < 0 ? target : target - Math.sign(target - chapter) * 0.9;
    }
    chapter = damp(chapter, target, 6.5, dt);
    if (Math.abs(chapter - target) < 0.0005) chapter = target;

    const scrolled = (scroll - lastScroll) / height;
    lastScroll = scroll;
    const velocity = damp(uniforms.uVelocity.value, dt > 0 ? (scrolled / dt) * 0.12 : 0, 9, dt);
    uniforms.uVelocity.value = Math.abs(velocity) < 0.0005 ? 0 : velocity;

    // Between the figures only sparse dust is left, and it moves with the
    // scroll. Nothing changes while the page rests, so skip the draw.
    const resting =
      CHAPTERS[Math.round(chapter)] === LAYOUT.field &&
      Number.isInteger(chapter) &&
      scrolled === 0 &&
      uniforms.uVelocity.value === 0 &&
      uniforms.uPulse.value.z > 3 &&
      !dirty;
    if (resting) return;
    dirty = false;

    uniforms.uTime.value = time;
    uniforms.uScroll.value = scroll / height;
    uniforms.uIntro.value = damp(uniforms.uIntro.value, 1, 2.2, dt);
    uniforms.uPulse.value.z += dt;

    spinVelocity = damp(spinVelocity, 0.14, 1.8, dt);
    spin += spinVelocity * dt;
    nudge = damp(nudge, 0, 1.5, dt);

    const [px, py] = toWorld(pointer.x, pointer.y);
    const p = uniforms.uPointer.value;
    p.x = damp(p.x, px, 12, dt);
    p.y = damp(p.y, py, 12, dt);
    p.z = damp(p.z, pointer.active ? 1 : 0, 5, dt);
    tilt.x = damp(tilt.x, pointer.active ? (pointer.x / width) * 2 - 1 : 0, 4, dt);
    tilt.y = damp(tilt.y, pointer.active ? (pointer.y / height) * 2 - 1 : 0, 4, dt);

    const from = Math.min(Math.floor(chapter), LAST_CHAPTER - 1);
    const mix = chapter - from;
    uniforms.uFrom.value = CHAPTERS[from];
    uniforms.uTo.value = CHAPTERS[from + 1];
    uniforms.uMix.value = mix;
    const fromRadius = poseChapter(from, heroRect, stageRect, time, uniforms.uFromMatrix.value);
    const toRadius = poseChapter(from + 1, heroRect, stageRect, time, uniforms.uToMatrix.value);
    uniforms.uRadius.value = fromRadius + (toRadius - fromRadius) * mix;

    if (bitsMoving) updateBits(dt);
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(tick);

  const pulse: SealScene["pulse"] = (at) => {
    const rect = heroStage.getBoundingClientRect();
    const [x, y] = toWorld(
      at?.x ?? rect.left + rect.width / 2,
      at?.y ?? rect.top + rect.height / 2,
    );
    uniforms.uPulse.value.set(x, y, 0);
  };

  return {
    setDigest: (hex) => {
      const next = digestToBits(hex);
      for (let i = 0; i < DIGEST_BITS; i++) {
        if (next[i] === goal[i]) continue;
        // Flips travel outward from the middle of the slab.
        delays[i] = 0.001 + Math.hypot((i % 16) - 7.5, Math.floor(i / 16) - 7.5) * 0.028;
      }
      goal = next;
      bitsMoving = true;
    },
    refreshColors,
    point: (at) => {
      pointer.active = at !== null;
      if (at) Object.assign(pointer, at);
    },
    pulse,
    drag: (deltaX) => {
      spin += deltaX * 0.008;
      spinVelocity = deltaX * 0.25;
      nudge = Math.max(-0.7, Math.min(0.7, nudge + deltaX * 0.005));
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      geometry.dispose();
      box.dispose();
      material.dispose();
      bits.dispose();
      renderer.dispose();
    },
  };
};
