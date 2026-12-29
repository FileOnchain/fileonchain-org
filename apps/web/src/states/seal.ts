import { create } from "zustand";
import { sha256HexUtf8 } from "@fileonchain/sdk";
import { countChangedBits } from "@/lib/seal/digest";

/**
 * `pending` until the browser is checked, `live` once the WebGL scene is
 * drawing, `static` when it cannot or should not (no WebGL2, reduced
 * motion, data saver), which shows the flat diagram instead.
 */
export type SealMode = "pending" | "live" | "static";

export const SEAL_DEFAULT_TEXT = "Anyone can verify it.";

interface SealState {
  mode: SealMode;
  text: string;
  /** SHA-256 of `text`, computed in this tab. The sculpture draws it. */
  digest: string;
  /** Bits that flipped on the last edit; null before the first one. */
  changedBits: number | null;
  setMode: (mode: SealMode) => void;
  setText: (text: string) => void;
}

export const useSealStates = create<SealState>((set, get) => ({
  mode: "pending",
  text: SEAL_DEFAULT_TEXT,
  digest: sha256HexUtf8(SEAL_DEFAULT_TEXT),
  changedBits: null,
  setMode: (mode) => set({ mode }),
  setText: (text) => {
    const digest = sha256HexUtf8(text);
    set({ text, digest, changedBits: countChangedBits(get().digest, digest) });
  },
}));
