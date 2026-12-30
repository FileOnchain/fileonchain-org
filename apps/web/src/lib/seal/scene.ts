import {
  BufferAttribute,
  Color,
  DataTexture,
  DepthTexture,
  Euler,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { DIGEST_BITS, digestToBits } from "./digest";
import { buildBeveledBox, buildSealGeometry, CUBE_COUNT, PLINTH_Y } from "./layouts";
import {
  fragmentShader,
  groundFragmentShader,
  groundVertexShader,
  shadowFragmentShader,
  turnedVertexShader,
  vertexShader,
} from "./shaders";
import { CHAPTERS, chapterFor, clamp01, explodeFor, LAST_CHAPTER, LAYOUT } from "./timeline";
import { buildTurnedParts } from "./turned";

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
const MAX_PIXEL_RATIO = 2;
/** Slow GPUs trade sharpness for motion, down to this. */
const MIN_PIXEL_RATIO = 1.25;
const SLOW_FRAME = 1 / 40;
/**
 * Directions to the key light. Flat shapes are lit over the viewer's left
 * shoulder; the digest from behind left, so its shadow falls toward us.
 */
const FRONT_LIGHT = new Vector3(-0.55, 0.8, 0.5).normalize();
const DIGEST_LIGHT = new Vector3(-0.78, 0.72, 0.02).normalize();
const PLINTH_HEIGHT = 0.075;
const GROUND_Y = PLINTH_Y - PLINTH_HEIGHT;
/** Must match `COLUMNS` in the vertex shader. */
const SHAPE_COLUMNS = 128;

/** Resting pose (pitch, yaw) and size per layout, indexed by `LAYOUT`. */
const POSES: readonly { pitch: number; yaw: number; size: number }[] = [
  { pitch: 0.8, yaw: 0, size: 0.9 },
  { pitch: -0.12, yaw: -0.5, size: 0.9 },
  { pitch: -0.14, yaw: -0.38, size: 0.98 },
  { pitch: 0.42, yaw: -0.55, size: 0.98 },
  { pitch: -0.12, yaw: -0.36, size: 0.94 },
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
  const box = buildBeveledBox();
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(box.index);
  // `position` is unused by the shader; three wants one to draw.
  const corners = new BufferAttribute(box.corners, 3);
  geometry.setAttribute("position", corners);
  geometry.setAttribute("aCorner", corners);
  geometry.setAttribute("normal", new BufferAttribute(box.normals, 3));
  geometry.instanceCount = CUBE_COUNT;
  const { data, seeds } = buildSealGeometry();
  const shapes = new DataTexture(
    data,
    SHAPE_COLUMNS,
    data.length / 4 / SHAPE_COLUMNS,
    RGBAFormat,
    FloatType,
  );
  shapes.minFilter = NearestFilter;
  shapes.magFilter = NearestFilter;
  shapes.needsUpdate = true;
  geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 2));

  // Digest bits: r is the blade height, g the heat of a recent flip ----
  const texels = new Uint8Array(DIGEST_BITS * 4);
  const bits = new DataTexture(texels, 16, 16, RGBAFormat, UnsignedByteType);
  bits.minFilter = NearestFilter;
  bits.magFilter = NearestFilter;
  const heights = new Float32Array(DIGEST_BITS);
  const heat = new Float32Array(DIGEST_BITS);
  const delays = new Float32Array(DIGEST_BITS);
  let goal = digestToBits(digest);
  let bitsMoving = true;

  // Shadows: the cubes are drawn once from the light into a depth texture.
  const shadowSize = window.innerWidth < 768 ? 1024 : 2048;
  const shadowTarget = new WebGLRenderTarget(shadowSize, shadowSize);
  shadowTarget.depthTexture = new DepthTexture(shadowSize, shadowSize);
  const lightCamera = new OrthographicCamera();

  const uniforms = {
    uFrom: { value: 0 },
    uTo: { value: 1 },
    uMix: { value: 0 },
    uFromMatrix: { value: new Matrix4() },
    uToMatrix: { value: new Matrix4() },
    uShapes: { value: shapes },
    uSpin: { value: 0 },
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
    uExplode: { value: 1 },
    uOpen: { value: 0 },
    uSweep: { value: 0 },
    uPaper: { value: new Color() },
    uPrimary: { value: new Color() },
    uAccent: { value: new Color() },
    uBackground: { value: new Color() },
    // The room the materials reflect, and the strength of its lights.
    uSky: { value: new Color() },
    uFloor: { value: new Color() },
    uStudio: { value: 1 },
    uKey: { value: 1 },
    uLightDirection: { value: FRONT_LIGHT.clone() },
    uLightMatrix: { value: new Matrix4() },
    uShadowMap: { value: shadowTarget.depthTexture },
    uGroundColor: { value: new Color() },
    uGroundAlpha: { value: 0 },
  };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // Its own scene, so the map is never read while it is being written.
  const shadowScene = new Scene();
  const shadowMaterial = new ShaderMaterial({
    vertexShader,
    fragmentShader: shadowFragmentShader,
    uniforms: { ...uniforms, uShadowMap: { value: null } },
    defines: { SHADOW_PASS: "" },
  });
  const shadowMesh = new Mesh(geometry, shadowMaterial);
  shadowMesh.frustumCulled = false;
  shadowScene.add(shadowMesh);

  const turnedGeometry = buildTurnedParts();
  const turnedMaterial = new ShaderMaterial({
    vertexShader: turnedVertexShader,
    fragmentShader,
    uniforms,
    defines: { TURNED: "" },
  });
  const turnedShadowMaterial = new ShaderMaterial({
    vertexShader: turnedVertexShader,
    fragmentShader: shadowFragmentShader,
    uniforms: { ...uniforms, uShadowMap: { value: null } },
    defines: { SHADOW_PASS: "" },
  });
  const turned = new Mesh(turnedGeometry, turnedMaterial);
  const turnedShadow = new Mesh(turnedGeometry, turnedShadowMaterial);
  for (const disc of [turned, turnedShadow]) {
    disc.matrixAutoUpdate = false;
    disc.frustumCulled = false;
  }
  scene.add(turned);
  shadowScene.add(turnedShadow);

  const groundGeometry = new PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2).translate(0, GROUND_Y, 0);
  const groundMaterial = new ShaderMaterial({
    vertexShader: groundVertexShader,
    fragmentShader: groundFragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
  });
  const ground = new Mesh(groundGeometry, groundMaterial);
  ground.matrixAutoUpdate = false;
  ground.frustumCulled = false;
  scene.add(ground);

  // Size ---------------------------------------------------------------
  let width = 1;
  let height = 1;
  let unitsPerPixel = 1;
  let dirty = true;
  let pixelRatioCap = MAX_PIXEL_RATIO;
  const resize = () => {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatioCap));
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

  let groundAlpha = 0;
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
    read(uniforms.uGroundColor.value, "--primary");
    uniforms.uGroundColor.value.multiplyScalar(dark ? 0.06 : 0.3);
    if (dark) {
      uniforms.uPaper.value.lerp(uniforms.uBackground.value, 0.62);
      uniforms.uSky.value.setRGB(0.42, 0.52, 0.8, LinearSRGBColorSpace);
      uniforms.uFloor.value.setRGB(0.07, 0.09, 0.17, LinearSRGBColorSpace);
    } else {
      uniforms.uSky.value.setRGB(1, 1, 1, LinearSRGBColorSpace);
      uniforms.uFloor.value.setRGB(0.5, 0.56, 0.72, LinearSRGBColorSpace);
    }
    uniforms.uStudio.value = dark ? 1.5 : 1.25;
    uniforms.uKey.value = dark ? 0.95 : 0.5;
    groundAlpha = dark ? 0.8 : 0.34;
    dirty = true;
  };
  refreshColors();

  // Pose of one chapter, written into `out` -----------------------------
  const euler = new Euler();
  const quaternion = new Quaternion();
  const position = new Vector3();
  const scale = new Vector3();
  const lightAt = new Vector3();
  let spin = 0;
  // The rings spin up to speed as the seal assembles, then coast.
  let spinVelocity = 2.6;
  let age = 0;
  let nudge = 0;
  const tilt = new Vector2();

  const poseChapter = (chapter: number, hero: DOMRect, stage: DOMRect, time: number, out: Matrix4) => {
    const layout = CHAPTERS[chapter];
    const rect = chapter === 0 ? hero : stage;
    const pose = POSES[layout];
    const [x, y] = toWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const radius = (Math.min(rect.width, rect.height * 1.25) / 2) * unitsPerPixel * pose.size;
    // The seal's rings turn on their own (uSpin); flat shapes sway.
    const yaw =
      layout === LAYOUT.digest ? pose.yaw : pose.yaw + Math.sin(time * 0.5) * 0.12 + nudge;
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
  let frameTime = 1 / 60;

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

    // Loading makes the first seconds uneven, so judge after those.
    frameTime += (dt - frameTime) * 0.03;
    if (age > 3 && frameTime > SLOW_FRAME && pixelRatioCap > MIN_PIXEL_RATIO) {
      pixelRatioCap = Math.max(Math.min(pixelRatioCap, window.devicePixelRatio) * 0.8, MIN_PIXEL_RATIO);
      frameTime = 1 / 60;
      resize();
    }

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
    // The seal arrives in layers, closes, and only then raises its blades.
    age += dt;
    const closing = clamp01((age - 0.15) / 1.5);
    uniforms.uIntro.value = damp(uniforms.uIntro.value, age > 0.7 ? 1 : 0, 3, dt);
    uniforms.uPulse.value.z += dt;

    spinVelocity = damp(spinVelocity, 0.09, 1.6, dt);
    spin += spinVelocity * dt;
    nudge = damp(nudge, 0, 1.5, dt);
    uniforms.uSpin.value = spin;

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

    // The dust field has no stage; light whichever end of the morph does.
    const solidFrom = CHAPTERS[from] !== LAYOUT.field;
    const solidTo = CHAPTERS[from + 1] !== LAYOUT.field;
    lightAt.setFromMatrixPosition(uniforms.uFromMatrix.value);
    if (!solidFrom) lightAt.setFromMatrixPosition(uniforms.uToMatrix.value);
    else if (solidTo) lightAt.lerp(position.setFromMatrixPosition(uniforms.uToMatrix.value), mix);
    // Only the digest stands on something; the other shapes float.
    const digestIsFrom = CHAPTERS[from] === LAYOUT.digest;
    const standing = digestIsFrom ? 1 - mix : CHAPTERS[from + 1] === LAYOUT.digest ? mix : 0;
    uniforms.uExplode.value = Math.max(
      (1 - closing) ** 3,
      from === 0 ? explodeFor(heroRect, scroll, height) : 1 - standing * standing * (3 - 2 * standing),
    );
    uniforms.uSweep.value = tilt.x * 0.9 + Math.sin(time * 0.35) * 0.3;
    const light = uniforms.uLightDirection.value;
    light.lerpVectors(FRONT_LIGHT, DIGEST_LIGHT, standing).normalize();
    const reach = uniforms.uRadius.value * 1.5;
    lightCamera.left = lightCamera.bottom = -reach;
    lightCamera.right = lightCamera.top = reach;
    lightCamera.near = 0;
    lightCamera.far = reach * 4;
    lightCamera.position.copy(lightAt).addScaledVector(light, reach * 2);
    lightCamera.lookAt(lightAt);
    lightCamera.updateMatrixWorld();
    lightCamera.updateProjectionMatrix();
    uniforms.uLightMatrix.value.multiplyMatrices(
      lightCamera.projectionMatrix,
      lightCamera.matrixWorldInverse,
    );

    ground.matrix.copy(digestIsFrom ? uniforms.uFromMatrix.value : uniforms.uToMatrix.value);
    ground.matrixWorldNeedsUpdate = true;
    // The lathe parts grow from the center in one piece, once the cable
    // around them starts to thin out.
    const arrived = clamp01((standing - 0.5) / 0.5);
    const open = arrived * arrived * (3 - 2 * arrived);
    uniforms.uOpen.value = open;
    for (const disc of [turned, turnedShadow]) {
      disc.visible = open > 0.01;
      disc.matrix.copy(ground.matrix).scale(scale.setScalar(open));
      disc.matrixWorldNeedsUpdate = true;
    }
    uniforms.uGroundAlpha.value = groundAlpha * open * open * uniforms.uIntro.value;
    ground.visible = standing > 0;

    if (bitsMoving) updateBits(dt);
    if (solidFrom || solidTo) {
      renderer.setRenderTarget(shadowTarget);
      renderer.clear();
      renderer.render(shadowScene, lightCamera);
      renderer.setRenderTarget(null);
    }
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
        // Bits run ring by ring, so flips travel outward from the hub.
        delays[i] = 0.001 + (i / DIGEST_BITS) * 0.35;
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
      material.dispose();
      shadowMaterial.dispose();
      shadowTarget.dispose();
      shapes.dispose();
      turnedGeometry.dispose();
      turnedMaterial.dispose();
      turnedShadowMaterial.dispose();
      groundGeometry.dispose();
      groundMaterial.dispose();
      bits.dispose();
      renderer.dispose();
    },
  };
};
