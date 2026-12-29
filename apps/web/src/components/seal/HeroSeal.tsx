"use client";

import * as React from "react";
import ChunkFlowVisual from "@/components/ChunkFlowVisual";
import { useSealStates } from "@/states/seal";

/**
 * HeroSeal, the hero figure: a turned seal whose 256 blades are the bits
 * of a real SHA-256 digest, in four rings. The visitor types, the text is hashed in this tab, and the
 * blades whose bits changed move. This component is the stage and the
 * controls; `SealCanvas` paints the seal behind it. Without WebGL or
 * with reduced motion the flat pipeline diagram takes the stage and the
 * input still hashes.
 */
const HeroSeal = () => {
  const { mode, text, digest, changedBits, setText } = useSealStates();
  const inputId = React.useId();
  const groups = digest.match(/.{8}/g) ?? [];

  return (
    <figure className="w-full">
      <div
        data-seal="hero"
        className={
          mode === "static"
            ? "flex w-full items-center"
            : "h-[320px] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing sm:h-[400px] lg:h-[440px]"
        }
      >
        {mode === "static" && <ChunkFlowVisual />}
      </div>

      <figcaption className="mx-auto mt-2 w-full max-w-[520px]">
        <label htmlFor={inputId} className="text-sm font-semibold text-foreground">
          Change one character
        </label>
        <input
          id={inputId}
          type="text"
          value={text}
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
          className="mt-2 h-11 w-full rounded-md border border-border bg-surface-elevated px-3 font-mono text-base text-foreground transition-colors duration-base ease-out-soft hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-sm"
        />
        <div
          role="group"
          aria-label="SHA-256 digest"
          className="mt-3 grid grid-cols-4 gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums text-foreground sm:text-xs"
        >
          {groups.map((group, i) => (
            <span key={i}>{group}</span>
          ))}
        </div>
        <p aria-live="polite" className="mt-2 text-xs leading-relaxed text-muted">
          {changedBits === null
            ? `Your text's SHA-256: 256 bits${mode === "static" ? "" : ", one blade each"}.`
            : `${changedBits} of 256 bits changed.`}{" "}
          Hashed in this tab, never sent.
        </p>
      </figcaption>
    </figure>
  );
};

export default HeroSeal;
