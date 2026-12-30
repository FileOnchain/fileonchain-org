"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import type { SealScene } from "@/lib/seal/scene";
import { useSealStates } from "@/states/seal";
import { useThemeStates } from "@/states/theme";

const stage = (name: "hero" | "story" | "story-stage") =>
  document.querySelector<HTMLElement>(`[data-seal="${name}"]`);

/** Reduced motion, data saver, and browsers without WebGL2 stay flat. */
const canAnimate = (): boolean => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return false;
  return typeof WebGL2RenderingContext !== "undefined";
};

/**
 * SealCanvas, the one WebGL layer of the homepage. It sits fixed behind
 * the page, ignores the pointer itself, and listens on the stages
 * (`data-seal="hero"`, `data-seal="story-stage"`) that the scene follows.
 * three.js is fetched when the browser is idle, after the headline paints.
 */
const SealCanvas = () => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [allowed, setAllowed] = React.useState(false);

  React.useEffect(() => {
    // Follows the OS setting live: turning reduced motion on mid-visit
    // unmounts the canvas and brings the flat diagram back.
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      const ok = canAnimate();
      setAllowed(ok);
      useSealStates.getState().setMode(ok ? "pending" : "static");
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const heroStage = stage("hero");
    const storyStage = stage("story-stage");
    const story = stage("story");
    if (!allowed || !canvas || !heroStage || !storyStage || !story) return;

    let scene: SealScene | null = null;
    let cancelled = false;
    const cleanups: (() => void)[] = [];
    const listen = <K extends keyof WindowEventMap>(
      target: Window | HTMLElement,
      type: K,
      handler: (event: WindowEventMap[K]) => void,
    ) => {
      target.addEventListener(type, handler as EventListener, { passive: true });
      cleanups.push(() => target.removeEventListener(type, handler as EventListener));
    };
    const { setMode } = useSealStates.getState();

    const start = async () => {
      try {
        const { createSealScene } = await import("@/lib/seal/scene");
        if (cancelled) return;
        scene = createSealScene({
          canvas,
          heroStage,
          storyStage,
          story,
          digest: useSealStates.getState().digest,
        });
      } catch {
        // No context (blocklisted GPU) or the chunk failed to load.
        if (!cancelled) setMode("static");
        return;
      }
      const live = scene;
      setMode("live");

      cleanups.push(
        useSealStates.subscribe((state, previous) => {
          if (state.digest === previous.digest) return;
          live.setDigest(state.digest);
          live.pulse();
        }),
        // ThemeProvider toggles the root class in an effect, after the
        // store has changed, so read the new palette a frame later.
        useThemeStates.subscribe(() => requestAnimationFrame(live.refreshColors)),
      );

      const lost = () => setMode("static");
      canvas.addEventListener("webglcontextlost", lost);
      cleanups.push(() => canvas.removeEventListener("webglcontextlost", lost));

      listen(window, "pointermove", (event) => {
        if (event.pointerType !== "touch") live.point({ x: event.clientX, y: event.clientY });
      });
      const leave = () => live.point(null);
      document.documentElement.addEventListener("pointerleave", leave);
      cleanups.push(() => document.documentElement.removeEventListener("pointerleave", leave));

      // Drag to turn, tap to send a ring through the cubes.
      for (const element of [heroStage, storyStage]) {
        let held: { id: number; x: number; moved: number } | null = null;
        listen(element, "pointerdown", (event) => {
          held = { id: event.pointerId, x: event.clientX, moved: 0 };
          element.setPointerCapture(event.pointerId);
        });
        listen(element, "pointermove", (event) => {
          if (!held || held.id !== event.pointerId) return;
          const delta = event.clientX - held.x;
          held.x = event.clientX;
          held.moved += Math.abs(delta);
          live.drag(delta);
        });
        listen(element, "pointerup", (event) => {
          if (held && held.moved < 6) live.pulse({ x: event.clientX, y: event.clientY });
          held = null;
        });
        listen(element, "pointercancel", () => {
          held = null;
        });
      }
    };

    // Safari has no requestIdleCallback.
    const idle = typeof window.requestIdleCallback === "function";
    const handle = idle
      ? window.requestIdleCallback(() => void start(), { timeout: 1500 })
      : window.setTimeout(() => void start(), 200);

    return () => {
      cancelled = true;
      if (idle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      cleanups.forEach((cleanup) => cleanup());
      scene?.dispose();
    };
  }, [allowed]);

  const mode = useSealStates((state) => state.mode);
  if (!allowed) return null;
  // Portaled to the body: the route fade puts a transform on an ancestor,
  // which would turn `fixed` into `absolute` while it runs.
  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden
      className={
        "pointer-events-none fixed inset-0 -z-10 h-full w-full transition-opacity duration-700 " +
        (mode === "live" ? "opacity-100" : "opacity-0")
      }
    />,
    document.body,
  );
};

export default SealCanvas;
