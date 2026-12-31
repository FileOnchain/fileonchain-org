import { BufferAttribute, type BufferGeometry, LatheGeometry, Vector2 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BIT_RINGS, PLINTH_Y, ringRadius } from "./layouts";

/**
 * The parts of the seal a lathe would make: the plinth, one carrier per
 * ring of blades, the copper bands, and the stone in the hub. They are one
 * mesh. `aPart` tells the shader each part's material, which layer of the
 * exploded view it belongs to, and how fast it turns.
 */

type Profile = readonly (readonly [radius: number, y: number])[];

interface Part {
  /** Outside edge from bottom to top, y measured from the plinth's top. */
  profile: Profile;
  tint: 0 | 1 | 2;
  /** 0 stays put; higher layers lift further. Mirrors `layerAt` in GLSL. */
  layer: number;
  speed: number;
}

const SEGMENTS = 192;

/** A closed band with chamfered shoulders. */
const band = (inner: number, outer: number, bottom: number, top: number): Profile => {
  const c = Math.min(outer - inner, top - bottom) * 0.28;
  return [
    [inner, bottom],
    [outer, bottom],
    [outer, top - c],
    [outer - c, top],
    [inner + c, top],
    [inner, top - c],
    [inner, bottom],
  ];
};

/** Splits every corner, so flats stay flat instead of shading round. */
const crisp = (profile: Profile): Vector2[] => {
  const points: Vector2[] = [];
  profile.forEach(([r, y], i) => {
    const near = (other: readonly [number, number] | undefined) => {
      if (!other) return;
      const length = Math.hypot(other[0] - r, other[1] - y);
      const k = Math.min(0.0015 / length, 0.3);
      points.push(new Vector2(r + (other[0] - r) * k, y + (other[1] - y) * k));
    };
    near(profile[i - 1]);
    near(profile[i + 1]);
  });
  return points;
};

const DOME_RADIUS = 0.135;
const dome: Profile = Array.from({ length: 15 }, (_, i) => {
  const a = (i / 14) * (Math.PI / 2);
  return [Math.max(Math.cos(a) * DOME_RADIUS, 0.0001), 0.085 + Math.sin(a) * 0.1] as const;
});

const parts = (): Part[] => [
  // Plinth: foot, waist, and reeded edge under a flat top.
  {
    profile: [
      [0.0001, -0.075],
      [1.004, -0.075],
      [1.02, -0.066],
      [1.02, -0.052],
      [1.004, -0.046],
      [1.004, -0.04],
      [1.022, -0.034],
      [1.022, -0.008],
      [1.01, 0],
      [0.0001, 0],
    ],
    tint: 0,
    layer: 0,
    speed: 0,
  },
  { profile: band(0.968, 0.984, 0, 0.02), tint: 2, layer: 0, speed: 0 },
  { profile: band(0.8, 0.824, 0, 0.05), tint: 2, layer: 0, speed: 0 },
  ...BIT_RINGS.flatMap((_, ring): Part[] => {
    const radius = ringRadius(ring);
    const layer = BIT_RINGS.length - ring;
    const speed = ring % 2 === 0 ? 1 : -1;
    return [
      { profile: band(radius - 0.062, radius + 0.06, -0.004, 0.006), tint: 0, layer, speed },
      { profile: band(radius + 0.06, radius + 0.068, -0.004, 0.014), tint: 2, layer, speed },
    ];
  }),
  // Hub: a stepped collar holding a polished cabochon.
  { profile: band(0.0001, 0.226, -0.004, 0.05), tint: 2, layer: 5, speed: 0.5 },
  { profile: band(0.13, 0.15, 0.05, 0.105), tint: 2, layer: 5, speed: 0.5 },
  { profile: dome, tint: 1, layer: 5, speed: 0.5 },
];

export const buildTurnedParts = (): BufferGeometry => {
  const geometries = parts().map(({ profile, tint, layer, speed }) => {
    const points = profile === dome ? dome.map(([r, y]) => new Vector2(r, y)) : crisp(profile);
    for (const point of points) point.y += PLINTH_Y;
    const geometry = new LatheGeometry(points, SEGMENTS);
    const count = geometry.getAttribute("position").count;
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) data.set([tint, layer, speed], i * 3);
    geometry.setAttribute("aPart", new BufferAttribute(data, 3));
    geometry.deleteAttribute("uv");
    return geometry;
  });
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  return merged;
};
