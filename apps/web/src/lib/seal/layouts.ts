import { LAYOUT } from "./timeline";

/**
 * Where every cube sits in every shape, and how it is stretched and
 * turned there. The same 3072 cubes play all of them, so a morph is one
 * vertex-shader mix: a page, a blade of the seal, and one dash of an
 * engraved line are all the same beveled box.
 *
 * Materials (`tint`): 0 porcelain, 1 sapphire, 2 copper, blends between.
 * Shapes fit a radius of about 1.
 */
export const CUBE_COUNT = 3072;
/** RGBA texels per cube and layout: position + tint, then size + angle. */
export const TEXELS_PER_CUBE = 2;

interface Cube {
  at: [x: number, y: number, z: number];
  size: [x: number, y: number, z: number];
  tint: number;
  /** Turn in the face plane; around the axis for the digest rings. */
  angle?: number;
}

/** Deterministic PRNG, so every visit gets the same composition. */
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const TAU = Math.PI * 2;
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/* Digest: the seal ------------------------------------------------------ */

/** Blades per ring, inside out. They add up to the 256 bits. */
export const BIT_RINGS = [40, 56, 72, 88];
/** Top face of the plinth the rings turn on. */
export const PLINTH_Y = -0.16;

/**
 * The digest is polar: `at` holds radius, height, and turning speed, and
 * the shader places it, so each ring can rotate on its own. The first 256
 * cubes are the bits in order; the shader sets their height.
 */
const buildDigest = (): Cube[] => {
  const cubes: Cube[] = [];
  const ring = (
    count: number,
    radius: number,
    speed: number,
    shape: (i: number) => { width: number; height: number; depth: number; tint: number },
  ) => {
    for (const i of range(count)) {
      const { width, height, depth, tint } = shape(i);
      cubes.push({
        at: [radius, PLINTH_Y + height / 2, speed],
        size: [width, height, depth],
        tint,
        angle: (i / count) * TAU,
      });
    }
  };
  /** A closed band: segments wide enough to overlap their neighbors. */
  const band = (count: number, radius: number, height: number, depth: number, speed: number) =>
    ring(count, radius, speed, () => ({
      width: ((TAU * radius) / count) * 1.12,
      height,
      depth,
      tint: 2,
    }));

  BIT_RINGS.forEach((count, r) =>
    ring(count, 0.3 + r * 0.14, r % 2 === 0 ? 1 : -1, () => ({
      width: 0.036,
      height: 1,
      depth: 0.112,
      tint: 1,
    })),
  );
  // Copper wire inlaid between the rings.
  band(90, 0.37, 0.01, 0.006, 0);
  band(120, 0.51, 0.01, 0.006, 0);
  band(150, 0.65, 0.01, 0.006, 0);
  // Inner collar and the studded cap it holds.
  band(72, 0.222, 0.1, 0.014, 0.5);
  for (const i of range(300)) {
    const share = (i + 0.5) / 300;
    const radius = 0.2 * Math.sqrt(share);
    cubes.push({
      at: [radius, PLINTH_Y + 0.06 + 0.12 * Math.sqrt(1 - share * 0.9), 0.5],
      size: [0.0185, 0.03, 0.0185],
      tint: 2,
      angle: i * 2.39996,
    });
  }
  // Bezel, minute track, and outer rim.
  band(200, 0.815, 0.055, 0.018, 0);
  ring(120, 0.895, 0, (i) => {
    const major = i % 10 === 0;
    return {
      width: major ? 0.014 : 0.006,
      height: 0.014,
      depth: major ? 0.085 : i % 5 === 0 ? 0.06 : 0.034,
      tint: major ? 2 : 1,
    };
  });
  band(240, 0.975, 0.03, 0.01, 0);
  return cubes;
};

/* Engraving helpers ------------------------------------------------------ */

type Curve = (t: number) => [x: number, y: number];

/** Cuts a curve into dashes of equal length that join into one line. */
const engrave = (
  curve: Curve,
  count: number,
  z: number,
  tint: number,
  thickness: (dash: { t: number; dx: number; dy: number }) => number,
): Cube[] => {
  const samples = count * 12;
  const points = range(samples + 1).map((i) => curve(i / samples));
  const lengths = [0];
  for (let i = 1; i <= samples; i++) {
    lengths.push(
      lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]),
    );
  }
  const step = lengths[samples] / count;
  let cursor = 0;
  const pointAt = (length: number): [number, number] => {
    while (cursor < samples && lengths[cursor] < length) cursor++;
    return points[cursor];
  };
  let from = points[0];
  return range(count).map((i) => {
    const to = pointAt((i + 1) * step);
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const width = thickness({ t: i / count, dx, dy });
    const cube: Cube = {
      at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, z],
      size: [Math.hypot(dx, dy) + width * 0.7, width, width],
      tint,
      angle: Math.atan(dy / (Math.abs(dx) < 1e-9 ? 1e-9 : dx)),
    };
    from = to;
    return cube;
  });
};

/** Overlaid petal curves, the rosette on banknotes and share certificates. */
const rosette = (
  [cx, cy]: [number, number],
  radius: number,
  petals: number,
  layers: number,
  dashes: number,
  z: number,
  tint: number,
  thickness: number,
): Cube[] =>
  range(layers).flatMap((layer) =>
    engrave(
      (t) => {
        const angle = t * TAU;
        const r = radius * (0.68 + 0.32 * Math.cos(petals * angle + (layer / layers) * TAU));
        return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
      },
      dashes,
      z + layer * 0.0015,
      tint,
      () => thickness,
    ),
  );

/** Interlaced waves, the security border of the same documents. */
const waveBand = (x0: number, x1: number, y: number, waves: number, dashes: number, z: number, tint: number) =>
  [0, 1, 2].flatMap((strand) =>
    engrave(
      (t) => [x0 + (x1 - x0) * t, y + Math.sin(t * TAU * waves + (strand / 3) * TAU) * 0.024],
      dashes,
      z + strand * 0.0015,
      tint,
      () => 0.0045,
    ),
  );

const slab = (width: number, height: number, at: Cube["at"], angle = 0): Cube => ({
  at,
  size: [width, height, 0.03],
  tint: 0,
  angle,
});

/** Lines of bars with the rhythm of words, ragged on the right. */
const textLines = (
  random: () => number,
  left: number,
  right: number,
  top: number,
  lines: number,
  z: number,
): Cube[] =>
  range(lines).flatMap((line) => {
    const cubes: Cube[] = [];
    const end = line === lines - 1 ? left + (right - left) * 0.45 : right - random() * 0.12;
    let x = left;
    while (x < end) {
      const width = Math.min(0.035 + random() * 0.12, end - x);
      if (width > 0.02) {
        cubes.push({
          at: [x + width / 2, top - line * 0.062, z],
          size: [width, 0.017, 0.012],
          tint: 1,
        });
      }
      x += width + 0.022;
    }
    return cubes;
  });

/* Sheet ------------------------------------------------------------------ */

const buildSheet = (random: () => number): Cube[] => {
  const cubes: Cube[] = [
    slab(1.34, 1.84, [0, 0, 0]),
    slab(1.34, 1.84, [0.03, -0.02, -0.07], -0.035),
    slab(1.34, 1.84, [0.06, -0.04, -0.14], -0.07),
  ];
  // A photograph as a halftone: ridges and a sun, drawn by dot size.
  const cols = 58;
  const rows = 26;
  for (const i of range(cols * rows)) {
    const u = (i % cols) / (cols - 1);
    const v = 1 - Math.floor(i / cols) / (rows - 1);
    const far = 0.52 + 0.13 * Math.sin(u * 7 + 0.6) + 0.05 * Math.sin(u * 17);
    const near = 0.27 + 0.12 * Math.sin(u * 5 + 3.4) + 0.04 * Math.sin(u * 13 + 1);
    const sun = Math.hypot((u - 0.72) * 2.2, v - 0.78) < 0.13;
    const tone = v < near ? 0.95 - (near - v) * 0.6 : v < far ? 0.62 - (far - v) * 0.7 : 0.2 - v * 0.1;
    const dot = sun ? 0.017 : 0.005 + 0.0135 * Math.max(0, tone);
    cubes.push({
      at: [(u - 0.5) * 1.12, 0.22 + v * 0.52, 0.02],
      size: [dot, dot, 0.01 + dot * 0.6],
      tint: sun ? 2 : 1,
      angle: Math.PI / 4,
    });
  }
  cubes.push(
    { at: [-0.31, 0.12, 0.022], size: [0.5, 0.042, 0.016], tint: 2 },
    { at: [0, 0.07, 0.018], size: [1.12, 0.004, 0.006], tint: 1 },
    ...textLines(random, -0.56, 0.56, 0.02, 7, 0.02),
    ...textLines(random, -0.56, 0.12, -0.5, 5, 0.02),
    ...rosette([0.38, -0.62], 0.17, 9, 4, 150, 0.022, 2, 0.005),
    ...waveBand(-0.56, 0.56, 0.83, 9, 110, 0.019, 0.7),
  );
  return cubes;
};

/* Signature -------------------------------------------------------------- */

/** A cursive scribble: a tall first letter, then shrinking loops. */
const signatureCurve: Curve = (t) => {
  const phase = t * TAU * 6.5;
  const height = 0.13 + 0.34 * Math.exp(-t * 9) + 0.12 * Math.exp(-(((t - 0.62) / 0.06) ** 2));
  const flourish = Math.max(0, t - 0.88) / 0.12;
  return [
    -0.76 + 1.45 * t - 0.1 * Math.sin(phase + 0.9) * (1 - flourish),
    height * Math.sin(phase) * (1 - flourish) + 0.1 * t + 0.02 + flourish * 0.05,
  ];
};

/** Dashes in the signature stroke; they come first, in writing order. */
export const SIGNATURE_CUBES = 900;

const buildSignature = (random: () => number): Cube[] => [
  // A pen presses harder on the way down.
  ...engrave(signatureCurve, SIGNATURE_CUBES, 0.09, 2, ({ dx, dy }) => {
    const down = -dy / (Math.hypot(dx, dy) || 1);
    return 0.014 + 0.016 * Math.max(0, down);
  }),
  slab(1.9, 1.16, [0, 0, 0]),
  slab(1.9, 1.16, [0.02, -0.03, -0.08], -0.02),
  ...rosette([0.5, 0.03], 0.42, 12, 5, 190, 0.019, 0.4, 0.0045),
  ...waveBand(-0.86, 0.86, 0.5, 14, 130, 0.019, 0.8),
  ...waveBand(-0.86, 0.86, -0.5, 14, 130, 0.019, 0.8),
  { at: [0, -0.33, 0.02], size: [1.66, 0.007, 0.01], tint: 1 },
  ...textLines(random, -0.83, -0.3, -0.38, 1, 0.02),
];

/* Chain ------------------------------------------------------------------ */

const BLOCK_X = [-0.92, -0.46, 0, 0.46, 0.92];
const BLOCK_HALF = 0.17;

const buildChain = (): Cube[] =>
  BLOCK_X.flatMap((x, block) => {
    const ours = block === 2;
    const cubes: Cube[] = [];
    const signs = [-1, 1];
    const h = BLOCK_HALF;
    // Twelve rails and eight joints make the case.
    for (const a of signs) {
      for (const b of signs) {
        const rail = 0.012;
        const long = h * 2;
        const tint = ours ? 2 : 1;
        cubes.push(
          { at: [x, a * h, b * h], size: [long, rail, rail], tint },
          { at: [x + a * h, 0, b * h], size: [rail, long, rail], tint },
          { at: [x + a * h, b * h, 0], size: [rail, rail, long], tint },
        );
        for (const c of signs) {
          cubes.push({ at: [x + a * h, b * h, c * h], size: [0.026, 0.026, 0.026], tint: 2 });
        }
      }
    }
    // The contents: a dense lattice for this anchor, a looser one elsewhere.
    const n = ours ? 7 : 5;
    const pitch = (h * 1.62) / n;
    for (const i of range(n ** 3)) {
      const cell = [i % n, Math.floor(i / n) % n, Math.floor(i / (n * n))];
      const size = pitch * (ours ? 0.86 : 0.5);
      cubes.push({
        at: cell.map((c, axis) => (c - (n - 1) / 2) * pitch + (axis === 0 ? x : 0)) as Cube["at"],
        size: [size, size, size],
        tint: ours ? 2 : (cell[0] + cell[1] + cell[2]) % 2 === 0 ? 1 : 0,
      });
    }
    if (block < BLOCK_X.length - 1) {
      const gap = 0.46 - h * 2;
      const middle = x + 0.23;
      for (const side of signs) {
        cubes.push({ at: [middle, 0, side * 0.03], size: [gap, 0.01, 0.01], tint: 2 });
      }
      for (const k of range(4)) {
        cubes.push({
          at: [middle + (k - 1.5) * gap * 0.24, 0, 0],
          size: [0.012, 0.05, 0.085],
          tint: 1,
        });
      }
    }
    return cubes;
  });

/* Envelope --------------------------------------------------------------- */

const FLAP_TIP = -0.06;
const ENVELOPE_TOP = 0.62;

const buildEnvelope = (random: () => number): Cube[] => {
  const cubes: Cube[] = [slab(2, ENVELOPE_TOP * 2, [0, 0, 0])];
  // The flap is a stack of narrowing slats, like a folded shade.
  const slats = 46;
  const drop = ENVELOPE_TOP - FLAP_TIP;
  for (const i of range(slats)) {
    const t = (i + 0.5) / slats;
    cubes.push({
      at: [0, ENVELOPE_TOP - t * drop, 0.025 + 0.02 * t],
      size: [2 * (1 - t), (drop / slats) * 0.94, 0.02],
      tint: 0,
    });
  }
  const crease = (x0: number, y0: number, x1: number, y1: number, z: number, width: number, tint: number) => {
    cubes.push({
      at: [(x0 + x1) / 2, (y0 + y1) / 2, z],
      size: [Math.hypot(x1 - x0, y1 - y0), width, width],
      tint,
      angle: Math.atan((y1 - y0) / (x1 - x0)),
    });
  };
  crease(-1, ENVELOPE_TOP, 0, FLAP_TIP, 0.05, 0.012, 2);
  crease(1, ENVELOPE_TOP, 0, FLAP_TIP, 0.05, 0.012, 2);
  crease(-0.98, -0.6, -0.22, -0.05, 0.017, 0.006, 0.6);
  crease(0.98, -0.6, 0.22, -0.05, 0.017, 0.006, 0.6);
  cubes.push(
    ...waveBand(-0.8, 0.8, -0.53, 14, 150, 0.018, 0.9),
    ...rosette([0, FLAP_TIP], 0.36, 14, 4, 190, 0.058, 0.5, 0.0045),
    ...textLines(random, -0.6, -0.2, -0.4, 1, 0.02),
  );
  // Closed with a small copy of the hero seal.
  const ring = (count: number, radius: number, depth: number, width: number, z: number, height: number, tint: number) => {
    for (const i of range(count)) {
      const a = (i / count) * TAU;
      cubes.push({
        at: [Math.cos(a) * radius, FLAP_TIP + Math.sin(a) * radius, z],
        size: [depth, width, height],
        tint,
        angle: a,
      });
    }
  };
  ring(96, 0.195, 0.016, 0.0145, 0.085, 0.05, 2);
  ring(48, 0.155, 0.05, 0.011, 0.085, 0.05, 1);
  ring(64, 0.115, 0.01, 0.0125, 0.09, 0.06, 2);
  for (const i of range(140)) {
    const share = (i + 0.5) / 140;
    const a = i * 2.39996;
    const r = 0.1 * Math.sqrt(share);
    cubes.push({
      at: [Math.cos(a) * r, FLAP_TIP + Math.sin(a) * r, 0.085 + 0.04 * Math.sqrt(1 - share)],
      size: [0.0145, 0.0145, 0.03],
      tint: 2,
      angle: a,
    });
  }
  return cubes;
};

/* Field ------------------------------------------------------------------ */

const buildField = (random: () => number): Cube[] =>
  range(CUBE_COUNT).map(() => {
    const pick = random();
    const size = 0.03 + random() * 0.035;
    return {
      at: [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1],
      size: [size, size, size],
      tint: pick < 0.22 ? 2 : pick < 0.62 ? 1 : 0,
    };
  });

/* Packing ---------------------------------------------------------------- */

export interface SealGeometry {
  /**
   * RGBA float data, one block of `CUBE_COUNT * TEXELS_PER_CUBE` texels
   * per layout, in `LAYOUT` order.
   */
  data: Float32Array;
  /** Per cube: random seed, and its order along the signature stroke. */
  seeds: Float32Array;
  /** Cubes each layout really uses; the rest wait at size zero. */
  used: number[];
}

export const buildSealGeometry = (): SealGeometry => {
  const random = mulberry32(0xf11e);
  const shapes: Cube[][] = [];
  shapes[LAYOUT.digest] = buildDigest();
  shapes[LAYOUT.sheet] = buildSheet(random);
  shapes[LAYOUT.signature] = buildSignature(random);
  shapes[LAYOUT.chain] = buildChain();
  shapes[LAYOUT.envelope] = buildEnvelope(random);
  shapes[LAYOUT.field] = buildField(random);

  const stride = TEXELS_PER_CUBE * 4;
  const data = new Float32Array(shapes.length * CUBE_COUNT * stride);
  shapes.forEach((cubes, layout) => {
    for (let i = 0; i < CUBE_COUNT; i++) {
      // Spare cubes hide inside a used one, so they appear from the shape.
      const spare = i >= cubes.length;
      const cube = spare ? cubes[(i * 7) % cubes.length] : cubes[i];
      const size = spare ? [0, 0, 0] : cube.size;
      data.set(
        [...cube.at, cube.tint, ...size, cube.angle ?? 0],
        (layout * CUBE_COUNT + i) * stride,
      );
    }
  });

  const seeds = new Float32Array(CUBE_COUNT * 2);
  for (let i = 0; i < CUBE_COUNT; i++) {
    seeds[i * 2] = random();
    seeds[i * 2 + 1] = i < SIGNATURE_CUBES ? i / SIGNATURE_CUBES : random() * 0.3;
  }
  return { data, seeds, used: shapes.map((cubes) => cubes.length) };
};

export interface BeveledBox {
  /** Which corner each vertex belongs to, as -1 or 1 per axis. */
  corners: Float32Array;
  normals: Float32Array;
  index: number[];
}

/**
 * A cube with one bevel ring per edge. Vertices carry a corner and a
 * normal instead of a position, so the shader can keep the bevel round
 * and constant however far a cube is stretched (corner * inset + normal *
 * radius). The smooth normals make 108 triangles read as a soft edge.
 */
export const buildBeveledBox = (): BeveledBox => {
  const corners: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  // Along one face axis: bevel edge, flat, flat, bevel edge.
  const steps = [
    [-1, -1],
    [-1, 0],
    [1, 0],
    [1, 1],
  ];
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    for (const side of [-1, 1]) {
      const start = corners.length / 3;
      for (const [cornerV, leanV] of steps) {
        for (const [cornerU, leanU] of steps) {
          const corner = [0, 0, 0];
          const normal = [0, 0, 0];
          corner[axis] = side;
          corner[u] = cornerU;
          corner[v] = cornerV;
          normal[axis] = side;
          normal[u] = leanU;
          normal[v] = leanV;
          const length = Math.hypot(...normal);
          corners.push(...corner);
          normals.push(...normal.map((n) => n / length));
        }
      }
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const a = start + row * 4 + col;
          const quad = side > 0 ? [a, a + 1, a + 5, a, a + 5, a + 4] : [a, a + 5, a + 1, a, a + 4, a + 5];
          index.push(...quad);
        }
      }
    }
  }
  return { corners: new Float32Array(corners), normals: new Float32Array(normals), index };
};
