import { describe, expect, it } from "vitest";
import { sha256HexUtf8 } from "@fileonchain/sdk";
import { countChangedBits, digestToBits } from "../src/lib/seal/digest";
import { buildSealGeometry, CUBE_COUNT, CUBE_SCALE } from "../src/lib/seal/layouts";
import { chapterFor, LAST_CHAPTER, LAYOUT, plateau, STORY_PANELS } from "../src/lib/seal/timeline";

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
  it("places every cube of every shape at a finite spot near the stage", () => {
    const { targets, seeds } = buildSealGeometry();
    expect(targets).toHaveLength(Object.keys(LAYOUT).length);
    expect(CUBE_SCALE).toHaveLength(targets.length);
    expect(seeds).toHaveLength(CUBE_COUNT * 2);
    for (const target of targets) {
      expect(target).toHaveLength(CUBE_COUNT * 4);
      for (let i = 0; i < target.length; i += 4) {
        const reach = Math.max(...target.subarray(i, i + 3).map(Math.abs));
        expect(reach).toBeLessThanOrEqual(1.15);
      }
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

  it("holds whole values", () => {
    expect(plateau(2.2)).toBe(2);
    expect(plateau(2.5)).toBeCloseTo(2.5);
    expect(plateau(2.8)).toBe(3);
  });
});
