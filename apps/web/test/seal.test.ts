import { describe, expect, it } from "vitest";
import { sha256HexUtf8 } from "@fileonchain/sdk";
import { countChangedBits, digestToBits } from "../src/lib/seal/digest";
import {
  BIT_RINGS,
  buildBeveledBox,
  buildSealGeometry,
  CUBE_COUNT,
  ringRadius,
  TEXELS_PER_CUBE,
} from "../src/lib/seal/layouts";
import { chapterFor, explodeFor, LAST_CHAPTER, LAYOUT, plateau, STORY_PANELS } from "../src/lib/seal/timeline";
import { buildTurnedParts } from "../src/lib/seal/turned";

describe("seal digest", () => {
  it("reads bits most significant first", () => {
    const bits = digestToBits("80".padEnd(62, "0") + "01");
    expect([...bits].flatMap((bit, i) => (bit ? [i] : []))).toEqual([0, 255]);
  });

  it("counts flipped bits", () => {
    const a = sha256HexUtf8("a");
    expect(countChangedBits(a, a)).toBe(0);
    expect(countChangedBits("00".repeat(32), "ff".repeat(32))).toBe(256);
  });
});

describe("seal layouts", () => {
  const { data, seeds, used } = buildSealGeometry();
  const layouts = Object.keys(LAYOUT).length;

  it("has one ring blade per digest bit", () => {
    expect(BIT_RINGS.reduce((sum, n) => sum + n, 0)).toBe(256);
  });

  it("fits every shape in the cube budget", () => {
    expect(used).toHaveLength(layouts);
    expect(Math.max(...used)).toBeLessThanOrEqual(CUBE_COUNT);
    expect(seeds).toHaveLength(CUBE_COUNT * 2);
  });

  it("places every cube of every shape at a finite spot near the stage", () => {
    expect(data).toHaveLength(layouts * CUBE_COUNT * TEXELS_PER_CUBE * 4);
    expect(data.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < data.length; i += TEXELS_PER_CUBE * 4) {
      expect(Math.max(...data.subarray(i, i + 3).map(Math.abs))).toBeLessThanOrEqual(1.15);
    }
  });
});

describe("turned parts", () => {
  it("lifts each carrier with the blades that stand on it", () => {
    const geometry = buildTurnedParts();
    const position = geometry.getAttribute("position");
    const part = geometry.getAttribute("aPart");
    BIT_RINGS.forEach((_, ring) => {
      const layers = new Set<number>();
      for (let i = 0; i < position.count; i++) {
        const radius = Math.hypot(position.getX(i), position.getZ(i));
        if (Math.abs(radius - ringRadius(ring)) < 0.063 && part.getY(i) > 0) layers.add(part.getY(i));
      }
      // Same rule as `layerAt` in the vertex shader.
      expect([...layers]).toEqual([4 - Math.floor((ringRadius(ring) - 0.23) / 0.14)]);
    });
  });
});

describe("beveled box", () => {
  it("winds every triangle outward", () => {
    const { corners, normals, index } = buildBeveledBox();
    expect(index).toHaveLength(108 * 3);
    const at = (i: number) =>
      [0, 1, 2].map((axis) => corners[i * 3 + axis] * 0.4 + normals[i * 3 + axis] * 0.1);
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [at(index[t]), at(index[t + 1]), at(index[t + 2])];
      const e1 = b.map((n, i) => n - a[i]);
      const e2 = c.map((n, i) => n - a[i]);
      const cross = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      const outward = cross.reduce((sum, n, i) => sum + n * (a[i] + b[i] + c[i]), 0);
      // Bevel corners pinch to a point, so a zero-area triangle is fine.
      expect(outward).toBeGreaterThanOrEqual(-1e-6);
    }
  });
});

describe("seal timeline", () => {
  const viewport = 1000;
  const hero = { top: 100, height: 400 };
  const far = { top: 5000, height: 5000 };

  it("rests on the digest, then lets go as the hero leaves", () => {
    expect(chapterFor(hero, far, viewport)).toBe(0);
    expect(chapterFor({ top: -400, height: 400 }, far, viewport)).toBe(1);
  });

  it("settles on one shape per centred panel", () => {
    const panel = far.height / STORY_PANELS;
    for (let i = 0; i < STORY_PANELS; i++) {
      const top = viewport / 2 - (i + 0.5) * panel;
      expect(chapterFor(hero, { top, height: far.height }, viewport)).toBe(2 + i);
    }
  });

  it("never runs backward while scrolling down, and ends as dust", () => {
    let previous = 0;
    for (let scroll = 0; scroll <= 12000; scroll += 10) {
      const chapter = chapterFor(
        { top: 100 - scroll, height: 400 },
        { top: 5000 - scroll, height: 4600 },
        viewport,
      );
      expect(chapter).toBeGreaterThanOrEqual(previous);
      expect(chapter - previous).toBeLessThan(0.1);
      previous = chapter;
    }
    expect(previous).toBe(LAST_CHAPTER);
  });

  it("shows the seal whole at rest, then opens it before it leaves", () => {
    for (const top of [100, 620]) {
      // On phones the figure starts below the middle of the screen.
      const at = (scroll: number) => explodeFor({ top: top - scroll, height: 400 }, scroll, viewport);
      expect(at(0)).toBe(0);
      expect(at(top + 200 - 440)).toBe(0);
      expect(at(top + 400)).toBe(1);
    }
  });

  it("holds whole values", () => {
    expect(plateau(2.2)).toBe(2);
    expect(plateau(2.5)).toBeCloseTo(2.5);
    expect(plateau(2.8)).toBe(3);
  });
});
