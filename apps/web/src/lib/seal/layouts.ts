import { DIGEST_BITS } from "./digest";
import { LAYOUT } from "./timeline";

/**
 * Where every cube sits in every shape. The same 3072 cubes play all of
 * them, so a morph is one vertex-shader mix and nothing is ever swapped.
 *
 * Each target is `x, y, z, tint`: 0 is paper, 1 the primary color, 2 the
 * accent. The digest packs its plate level into `w` instead, because its
 * tint and height come from the live bits. Shapes fit a radius of about 1.
 */
export const PLATES = 12;
export const CUBE_COUNT = DIGEST_BITS * PLATES;

/** Cube size per layout, indexed by `LAYOUT`. */
export const CUBE_SCALE: readonly (readonly [number, number, number])[] = [
  [0.084, 0.036, 0.084],
  [0.026, 0.026, 0.03],
  [0.024, 0.024, 0.03],
  [0.032, 0.032, 0.032],
  [0.028, 0.028, 0.034],
  [0.05, 0.05, 0.05],
];

/** Deterministic PRNG, so every visit gets the same composition. */
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

type Point = [x: number, y: number, z: number, tint: number];

const digestPoint = (i: number): Point => {
  const pillar = Math.floor(i / PLATES);
  const plate = i % PLATES;
  return [
    ((pillar % 16) - 7.5) * 0.096,
    plate * 0.043 - 0.24,
    (Math.floor(pillar / 16) - 7.5) * 0.096,
    plate,
  ];
};

const SHEET_COLS = 48;
const SHEET_ROWS = CUBE_COUNT / SHEET_COLS;
/** Right margin of each text line, as a column; ragged like real copy. */
const LINE_ENDS = [22, 41, 38, 42, 30, 0, 40, 42, 36, 41, 18];

const sheetPoint = (i: number): Point => {
  const col = i % SHEET_COLS;
  const row = Math.floor(i / SHEET_COLS);
  const pitch = 0.0305;
  let x = (col - (SHEET_COLS - 1) / 2) * pitch;
  let y = ((SHEET_ROWS - 1) / 2 - row) * pitch;
  let z = 0;
  // Dog-ear: cubes past the diagonal fold over onto the page.
  const past = col - row - (SHEET_COLS - 11);
  if (past > 0) {
    x -= past * pitch;
    y -= past * pitch;
    z = 0.05;
    return [x, y, z, 1];
  }
  const line = Math.floor((row - 8) / 5);
  const inLine = row >= 8 && (row - 8) % 5 < 2 && line < LINE_ENDS.length;
  if (inLine && col >= 6 && col < LINE_ENDS[line]) return [x, y, 0.035, line === 0 ? 2 : 1];
  return [x, y, z, 0];
};

export const SIGNATURE_CUBES = 1700;

/** A cursive scribble: a tall first letter, then shrinking loops. */
const signatureCurve = (t: number): [number, number] => {
  const phase = t * Math.PI * 2 * 6.5;
  const height = 0.13 + 0.34 * Math.exp(-t * 9) + 0.12 * Math.exp(-(((t - 0.62) / 0.06) ** 2));
  const flourish = Math.max(0, t - 0.88) / 0.12;
  return [
    -0.82 + 1.55 * t - 0.1 * Math.sin(phase + 0.9) * (1 - flourish),
    height * Math.sin(phase) * (1 - flourish) + 0.1 * t - 0.02 + flourish * 0.05,
  ];
};

const signaturePoint = (i: number, random: () => number): Point => {
  if (i < SIGNATURE_CUBES) {
    const t = i / (SIGNATURE_CUBES - 1);
    const [x, y] = signatureCurve(t);
    const nib = 0.018;
    return [x + (random() - 0.5) * nib, y + (random() - 0.5) * nib, 0.2 + (random() - 0.5) * nib, 2];
  }
  // The page under it: a dotted sheet with one signing line.
  const k = i - SIGNATURE_CUBES;
  if (k < 220) return [-0.88 + (k / 219) * 1.76, -0.34, 0.02, 1];
  const n = k - 220;
  return [((n % 48) - 23.5) * 0.041, (11.5 - Math.floor(n / 48)) * 0.054, 0, 0];
};

const BLOCK_X = [-0.92, -0.46, 0, 0.46, 0.92];
const BLOCK_HALF = 0.16;
const CORE_CUBES = 768;
const EDGE_CUBES = 1920;

/** Point `t` along edge `e` (0 to 11) of a cube with half size `h`. */
const edgePoint = (e: number, t: number, h: number): [number, number, number] => {
  const along = (t * 2 - 1) * h;
  const a = e & 1 ? h : -h;
  const b = e & 2 ? h : -h;
  if (e < 4) return [along, a, b];
  if (e < 8) return [a, along, b];
  return [a, b, along];
};

const chainPoint = (i: number): Point => {
  if (i < CORE_CUBES) {
    // The digest, packed solid into the middle block: 8 x 12 x 8.
    const pitch = (BLOCK_HALF * 2) / 8;
    return [
      ((i % 8) - 3.5) * pitch,
      (Math.floor(i / 64) - 5.5) * ((BLOCK_HALF * 2) / 12),
      ((Math.floor(i / 8) % 8) - 3.5) * pitch,
      2,
    ];
  }
  if (i < CORE_CUBES + EDGE_CUBES) {
    const k = i - CORE_CUBES;
    const block = [0, 1, 3, 4][Math.floor(k / 480)];
    const inBlock = k % 480;
    const [x, y, z] = edgePoint(Math.floor(inBlock / 40), (inBlock % 40) / 39, BLOCK_HALF);
    return [BLOCK_X[block] + x, y, z, block === 1 || block === 3 ? 1 : 0.6];
  }
  const k = i - CORE_CUBES - EDGE_CUBES;
  const link = Math.floor(k / 96);
  const n = k % 96;
  const gap = 0.46 - BLOCK_HALF * 2;
  return [
    BLOCK_X[link] + BLOCK_HALF + ((n % 24) / 23) * gap,
    n % 48 < 24 ? 0.02 : -0.02,
    n < 48 ? 0.02 : -0.02,
    1,
  ];
};

const BODY_COLS = 64;
const BODY_CUBES = BODY_COLS * 40;

const envelopePoint = (i: number): Point => {
  if (i < BODY_CUBES) {
    const u = ((i % BODY_COLS) / (BODY_COLS - 1)) * 2 - 1;
    const v = 1 - (Math.floor(i / BODY_COLS) / 39) * 2;
    // Flap edge runs from both top corners to just under the middle.
    const flap = 1 - (1 - Math.abs(u)) * 1.12;
    const crease = Math.abs(v - flap) < 0.05;
    const inFlap = v > flap;
    const border = Math.abs(u) > 0.975 || Math.abs(v) > 0.96;
    const z = inFlap ? 0.03 + (1 - v) * 0.05 : 0;
    return [u, v * 0.62, z, crease || border ? 1 : 0];
  }
  // Wax seal on the flap tip, filled as a sunflower spiral.
  const k = i - BODY_CUBES;
  const share = k / (CUBE_COUNT - BODY_CUBES);
  const angle = k * 2.39996;
  const radius = 0.19 * Math.sqrt(share);
  const rim = share > 0.8 ? 0.045 : 0;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius - 0.07, 0.15 + rim, 2];
};

export interface SealGeometry {
  /** One vec4 buffer per layout, indexed by `LAYOUT`. */
  targets: Float32Array[];
  /** Per cube: random seed, and its order along the signature stroke. */
  seeds: Float32Array;
}

export const buildSealGeometry = (): SealGeometry => {
  const random = mulberry32(0xf11e);
  const targets = Object.keys(LAYOUT).map(() => new Float32Array(CUBE_COUNT * 4));
  const seeds = new Float32Array(CUBE_COUNT * 2);
  for (let i = 0; i < CUBE_COUNT; i++) {
    targets[LAYOUT.digest].set(digestPoint(i), i * 4);
    targets[LAYOUT.sheet].set(sheetPoint(i), i * 4);
    targets[LAYOUT.signature].set(signaturePoint(i, random), i * 4);
    targets[LAYOUT.chain].set(chainPoint(i), i * 4);
    targets[LAYOUT.envelope].set(envelopePoint(i), i * 4);
    const tint = random();
    targets[LAYOUT.field].set(
      [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1, tint < 0.12 ? 2 : tint < 0.5 ? 1 : 0],
      i * 4,
    );
    seeds[i * 2] = random();
    seeds[i * 2 + 1] = i < SIGNATURE_CUBES ? i / SIGNATURE_CUBES : random() * 0.3;
  }
  return { targets, seeds };
};
