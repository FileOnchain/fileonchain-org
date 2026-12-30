"use client";

import * as React from "react";

interface BackgroundMeshProps {
  className?: string;
}

/**
 * BackgroundMesh, the light behind the hero: one soft pool of the primary
 * color under the 3D digest and a faint warm answer in the far corner, on
 * otherwise plain paper. Two hues only; more of them mix to gray.
 */
const BackgroundMesh = ({ className }: BackgroundMeshProps) => (
  <div
    aria-hidden
    className={
      "pointer-events-none absolute inset-0 -z-10 overflow-hidden " + (className ?? "")
    }
  >
    <div
      className="absolute inset-0"
      style={{
        backgroundImage: `
          radial-gradient(ellipse 46% 52% at 72% 36%, color-mix(in srgb, var(--mesh-a) 15%, transparent) 0%, transparent 100%),
          radial-gradient(ellipse 38% 40% at 4% 0%, color-mix(in srgb, var(--mesh-b) 7%, transparent) 0%, transparent 100%)
        `,
      }}
    />

    {/* Hard-edges grid sits above the mesh so the warm light "shines through" it. */}
    <div className="absolute inset-0 bg-grid bg-grid-fade animate-grid-pulse opacity-90" />

    {/* Vertical fade so the hero dissolves into the page bg instead of feeling cut. */}
    <div
      className="absolute inset-x-0 bottom-0 h-40"
      style={{
        background: "linear-gradient(180deg, transparent 0%, var(--background) 95%)",
      }}
    />
  </div>
);

export default BackgroundMesh;
