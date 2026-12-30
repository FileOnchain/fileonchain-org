/**
 * Scroll timeline of the homepage seal, as pure math.
 *
 * The scene reads one number, the chapter. Whole values are settled
 * shapes; the fraction between two of them is the morph.
 *
 *   0 digest (hero) · 1 field · 2 sheet · 3 digest · 4 signature
 *   5 chain · 6 envelope · 7 field
 */
export const LAYOUT = {
  digest: 0,
  sheet: 1,
  signature: 2,
  chain: 3,
  envelope: 4,
  field: 5,
} as const;

export const CHAPTERS = [
  LAYOUT.digest,
  LAYOUT.field,
  LAYOUT.sheet,
  LAYOUT.digest,
  LAYOUT.signature,
  LAYOUT.chain,
  LAYOUT.envelope,
  LAYOUT.field,
] as const;

export const LAST_CHAPTER = CHAPTERS.length - 1;

/** Story panels: the intro plus the four pipeline steps. */
export const STORY_PANELS = 5;

export const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** Holds each whole value for a while, then eases to the next one. */
export const plateau = (n: number, hold = 0.24): number => {
  const base = Math.floor(n);
  const k = clamp01((n - base - hold) / (1 - hold * 2));
  return base + k * k * (3 - 2 * k);
};

/** The part of a DOMRect the timeline needs, in viewport pixels. */
export interface Span {
  top: number;
  height: number;
}

export const chapterFor = (hero: Span, story: Span, viewport: number): number => {
  if (story.top >= viewport) {
    // The hero sculpture lets go once a third of it has left the screen.
    return clamp01((-hero.top - hero.height * 0.3) / (hero.height * 0.6));
  }
  const panel = story.height / STORY_PANELS;
  const index = (viewport / 2 - story.top) / panel - 0.5;
  if (index <= 0) return 1 + clamp01((viewport - story.top) / (viewport * 0.8));

  const bottom = story.top + story.height;
  const exit = clamp01((viewport * 0.85 - bottom) / (viewport * 0.55));
  if (exit > 0) return LAST_CHAPTER - 1 + exit;
  return 2 + plateau(Math.min(index, STORY_PANELS - 1));
};

/**
 * How far the hero seal has come apart into layers, 0 to 1. It starts as
 * soon as the figure moves up from its resting place, or on short screens
 * from just above the middle, so it is always seen whole first.
 */
export const explodeFor = (hero: Span, scroll: number, viewport: number): number => {
  const center = hero.top + hero.height / 2;
  const start = Math.min(center + scroll, viewport * 0.44);
  const k = clamp01((start - center) / (viewport * 0.36));
  return k * k * (3 - 2 * k);
};
