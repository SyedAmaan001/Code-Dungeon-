"use client";
/**
 * Hosts the optional Unity world. Unity is scenery: it gets an answer-free snapshot, asks to
 * enter levels, and everything it offers is also on the 2D map, which is always one link away.
 */
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { WorldSnapshot } from "@/world/snapshot";
import { Icon } from "../art/icons";
import { worldSupport } from "./browser";
import { MAP_PATH, WORLD_PATH } from "./config";
import {
  startWorldSession,
  type WorldFailure,
  type WorldSession,
  type WorldStatus,
} from "./session";
import { createWorldInstance } from "./unity-loader";

const FAILURE_TEXT: Record<WorldFailure, string> = {
  unsupported:
    "The 3D world needs a desktop browser with WebAssembly, and a keyboard or a gamepad.",
  load: "The 3D world could not be loaded.",
  timeout: "The 3D world is taking too long to load.",
  contract: "This version of the 3D world doesn't match the game.",
  crashed: "The 3D world stopped working.",
};

const KEY_EVENTS = ["keydown", "keypress", "keyup"] as const;

export function WorldClient({ snapshot }: { snapshot: WorldSnapshot }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<WorldSession | null>(null);
  const latest = useRef({ snapshot, router });
  const [status, setStatus] = useState<WorldStatus>({ kind: "loading", progress: 0 });
  const [notice, setNotice] = useState("");
  const id = useId();

  useEffect(() => {
    latest.current = { snapshot, router };
    sessionRef.current?.update(snapshot);
  }, [snapshot, router]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Unity cancels the keys it hears while the canvas has the focus, which would trap keyboard
    // users. This runs before Unity's listeners: Tab keeps moving the focus, and Escape gives
    // it up (while the mouse is captured, the browser uses the first Escape to release it).
    const onKey = (event: KeyboardEvent) => {
      if (document.activeElement !== canvas) return;
      if (event.key !== "Tab" && event.key !== "Escape") return;
      event.stopImmediatePropagation();
      if (event.key === "Escape" && event.type === "keydown") canvas.blur();
    };
    for (const type of KEY_EVENTS) window.addEventListener(type, onKey, true);

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const session = startWorldSession({
      snapshot: latest.current.snapshot,
      reducedMotion: motion.matches,
      events: window,
      support: worldSupport,
      createInstance: (onProgress, onError) => createWorldInstance(canvas, onProgress, onError),
      onStatus: setStatus,
      onEnter: (href) => latest.current.router.push(href),
      onLocked: (level) =>
        setNotice(`Level ${level.number} is still sealed. Complete the rooms before it first.`),
    });
    sessionRef.current = session;
    const onMotion = () => session.setReducedMotion(motion.matches);
    motion.addEventListener("change", onMotion);

    return () => {
      for (const type of KEY_EVENTS) window.removeEventListener(type, onKey, true);
      motion.removeEventListener("change", onMotion);
      sessionRef.current = null;
      session.dispose();
    };
  }, []);

  const failed = status.kind === "failed";
  const percent = status.kind === "loading" ? Math.round(status.progress * 100) : 100;

  return (
    <div className="stack">
      <div className="world-stage" hidden={failed}>
        {/* Keys reach Unity only while the canvas has the focus, and Unity cancels the click
            that would normally give it. */}
        <canvas
          ref={canvasRef}
          id={`world${id}`}
          className="world-stage__canvas"
          tabIndex={0}
          role="application"
          aria-label="3D world"
          aria-describedby={`${id}controls`}
          onPointerDown={(event) => event.currentTarget.focus()}
        />
        {status.kind === "loading" && (
          <div className="world-stage__loading">
            <p>Loading the 3D world…</p>
            <div
              className="meter"
              role="progressbar"
              aria-label="Loading the 3D world"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <div className="meter__fill" style={{ width: `${percent}%` }} />
            </div>
            <p className="muted">You can use the 2D map while you wait.</p>
          </div>
        )}
      </div>

      {failed && (
        <div className="frame empty" role="alert">
          <Icon name="alert" size={36} />
          <h2>The 3D world is not available</h2>
          <p>
            {FAILURE_TEXT[status.reason]} Your saved progress is safe, and every room is on the 2D
            map.
          </p>
          <div className="row" style={{ justifyContent: "center" }}>
            <a className="btn btn--primary" href={MAP_PATH}>
              <Icon name="map" size={18} /> Open the 2D map
            </a>
            {status.reason !== "unsupported" && (
              <a className="btn" href={WORLD_PATH}>
                Try again
              </a>
            )}
          </div>
        </div>
      )}

      <p className="world-notice" role="status">
        {notice}
      </p>

      <section className="frame" aria-labelledby={`${id}title`}>
        <h2 id={`${id}title`} className="frame__title">
          Controls
        </h2>
        <ul id={`${id}controls`} className="world-controls">
          <li>Click the world, or move to it with Tab, before you use the keys</li>
          <li>
            <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or left stick: walk
          </li>
          <li>
            <kbd>Shift</kbd> or left stick press: run
          </li>
          <li>Mouse or right stick: look around</li>
          <li>
            <kbd>E</kbd> or the left face button: use a gate or examine something
          </li>
          <li>
            <kbd>Esc</kbd> releases the mouse, then the keyboard; <kbd>Tab</kbd> moves on
          </li>
        </ul>
      </section>
    </div>
  );
}
