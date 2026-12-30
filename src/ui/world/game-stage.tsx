"use client";
/**
 * The 3D game: Unity's canvas full screen, with the HUD and every panel as normal HTML over it.
 * Unity is scenery. It gets ids and which monsters are beaten, and asks for panels. Answers go to
 * the server from here, and Unity is only told to show what the server decided.
 */
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { PublicLevel } from "@/learning/projection";
import type { SubmitView } from "@/services/presenter";
import { startLevelMessage, type WorldLevel } from "@/world/levels";
import type { WorldSnapshot } from "@/world/snapshot";
import { Icon } from "../art/icons";
import { formatXp } from "../labels";
import { useChallenges, type ChallengeProgress } from "../level-room/use-challenges";
import { worldSupport } from "./browser";
import { WORLD_PATH, WORLD_STILL } from "./config";
import { RunePanel, RunesAgain, SpellPanel, VictoryPanel, type NextLevel } from "./panels";
import {
  startWorldSession,
  type WorldFailure,
  type WorldSession,
  type WorldStatus,
} from "./session";
import { createWorldInstance } from "./unity-loader";

const FAILURE_TEXT: Record<WorldFailure, string> = {
  unsupported: "The dungeon needs a desktop browser with a keyboard or a gamepad.",
  load: "The dungeon could not be loaded.",
  timeout: "The dungeon is taking too long to load.",
  contract: "This version of the dungeon doesn't match the game.",
  crashed: "The dungeon stopped working.",
};

const KEY_EVENTS = ["keydown", "keypress", "keyup"] as const;

type Panel =
  | { kind: "rune"; index: number }
  | { kind: "fight"; challengeId: string; runes: boolean }
  | { kind: "victory" };

export interface GameStageProps {
  snapshot: WorldSnapshot;
  place: WorldLevel;
  level: PublicLevel;
  progress: Record<string, ChallengeProgress>;
  xp: { total: number; level: number; levelMax: number };
  next?: NextLevel;
}

export function GameStage({ snapshot, place, level, progress, xp, next }: GameStageProps) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<WorldSession | null>(null);
  const [status, setStatus] = useState<WorldStatus>({ kind: "loading", progress: 0 });
  const [panel, setPanel] = useState<Panel | null>(null);
  const [runesRead, setRunesRead] = useState<readonly number[]>([]);
  const work = useChallenges(level.id, level.challenges, progress);
  const latest = useRef({ snapshot, router, place, solved: work.solved });
  const id = useId();
  const levelHref = `/play/level/${encodeURIComponent(level.id)}`;

  useEffect(() => {
    latest.current = { snapshot, router, place, solved: work.solved };
    sessionRef.current?.update(snapshot);
  });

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

    /** A captured mouse can't reach a panel's buttons. */
    const open = (panel: Panel) => {
      document.exitPointerLock?.();
      setPanel(panel);
    };
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const session = startWorldSession({
      snapshot: latest.current.snapshot,
      level: () => startLevelMessage(latest.current.place, latest.current.solved),
      reducedMotion: motion.matches,
      events: window,
      support: worldSupport,
      createInstance: (onProgress, onError) => createWorldInstance(canvas, onProgress, onError),
      onStatus: (next) => {
        if (next.kind === "failed" && next.reason === "unsupported") {
          // Phones and old browsers play the same level on its page.
          window.location.replace(
            `/play/level/${encodeURIComponent(latest.current.place.levelId)}`,
          );
          return;
        }
        setStatus(next);
        if (next.kind === "failed") setPanel(null);
        if (next.kind === "running") canvas.focus();
      },
      onEnter: (href) => latest.current.router.push(href),
      onLocked: () => {},
      onRune: (index) => {
        if (!latest.current.place.runes[index]) return session.closePanel();
        setRunesRead((read) => (read.includes(index) ? read : [...read, index]));
        open({ kind: "rune", index });
      },
      onMonster: (challengeId) => {
        if (!latest.current.place.monsters.some((m) => m.challengeId === challengeId))
          return session.closePanel();
        open({ kind: "fight", challengeId, runes: false });
      },
      onGate: () => open({ kind: "victory" }),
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

  function close() {
    setPanel(null);
    sessionRef.current?.closePanel();
    canvasRef.current?.focus();
  }

  /** Only a judged answer moves the fight. After an error nobody knows the outcome. */
  function onResult(challengeId: string, view: SubmitView) {
    if (view.status === "evaluated")
      sessionRef.current?.playOutcome(challengeId, view.correct ? "hit" : "miss");
  }

  const failed = status.kind === "failed";
  const running = status.kind === "running";
  const percent = status.kind === "loading" ? Math.round(status.progress * 100) : 100;
  const beaten = place.monsters.filter((m) => work.solved(m.challengeId)).length;
  const objective =
    beaten === place.monsters.length
      ? "The gate has opened. Walk through it"
      : beaten === 0 && runesRead.length < place.runes.length
        ? `Read the rune stones: ${runesRead.length} of ${place.runes.length}`
        : `Defeat the skeletons: ${beaten} of ${place.monsters.length}`;
  const foe =
    panel?.kind === "fight" && place.monsters.find((m) => m.challengeId === panel.challengeId);
  const challenge =
    panel?.kind === "fight" && level.challenges.find((c) => c.id === panel.challengeId);

  return (
    <main
      id="main"
      className="game"
      data-zone="overgrown-gate"
      data-panel={panel?.kind}
      style={{ "--still": `url(${WORLD_STILL})` } as React.CSSProperties}
    >
      <h1 className="sr-only">
        Level {level.number}: {level.title}
      </h1>
      {/* Keys reach Unity only while the canvas has the focus, and Unity cancels the click
          that would normally give it. */}
      <canvas
        ref={canvasRef}
        id={`world${id}`}
        className="game__canvas"
        hidden={failed}
        tabIndex={panel ? -1 : 0}
        role="application"
        aria-label="3D world"
        aria-describedby={`${id}controls`}
        onPointerDown={(event) => {
          if (!panel) event.currentTarget.focus();
        }}
      />

      <header className="hud">
        <div className="hud__plate">
          <span className="hud__level">Level {level.number}</span>
          <span className="hud__title">{place.place}</span>
        </div>
        <div className="hud__end">
          <span className="xp-chip" title="Lifetime XP">
            <Icon name="gem" size={16} />
            <span>
              {formatXp(xp.total)}
              <span className="sr-only"> experience points</span>
              <span aria-hidden="true"> XP</span>
            </span>
          </span>
          {/* Plain links: loading a new document restores the normal security policy. */}
          <a className="hud__link" href={levelHref}>
            <Icon name="scroll" size={18} /> Page version
          </a>
          <a className="hud__link" href="/play">
            <Icon name="home" size={18} /> Camp
          </a>
        </div>
      </header>

      {running && !panel && (
        <div className="hud__foot">
          <p className="hud__goal" role="status">
            <Icon name="flag" size={18} /> {objective}
          </p>
          <ul id={`${id}controls`} className="hud__keys">
            <li>
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> walk
            </li>
            <li>
              <kbd>Shift</kbd> run
            </li>
            <li>
              <kbd>Mouse</kbd> look, after a click
            </li>
            <li>
              <kbd>E</kbd> use
            </li>
            <li>
              <kbd>Esc</kbd> free the mouse
            </li>
          </ul>
        </div>
      )}

      {status.kind === "loading" && (
        <div className="game__cover">
          <p className="stone__eyebrow">Level {level.number}</p>
          <p className="game__name">{place.place}</p>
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
          <p className="muted">
            {percent < 90 ? "Lighting the lanterns…" : "Waking what sleeps here…"}
          </p>
        </div>
      )}

      {failed && (
        <div className="game__cover" role="alert">
          <div className="stone stone--notice">
            <h2>The dungeon is out of reach</h2>
            <p>{FAILURE_TEXT[status.reason]} Your progress is saved.</p>
            <div className="stone__actions">
              <a className="btn btn--primary" href={levelHref}>
                Play this level as a page
              </a>
              <a className="btn" href={WORLD_PATH}>
                Try again
              </a>
            </div>
          </div>
        </div>
      )}

      {panel?.kind === "rune" && (
        <RunePanel level={level} place={place} index={panel.index} onClose={close} />
      )}
      {panel?.kind === "fight" &&
        foe &&
        challenge &&
        (panel.runes ? (
          <RunesAgain
            level={level}
            place={place}
            onBack={() => setPanel({ ...panel, runes: false })}
          />
        ) : (
          <SpellPanel
            key={challenge.id}
            challenge={challenge}
            name={foe.name}
            work={work}
            savedExplanation={progress[challenge.id]?.explanation}
            onResult={(view) => onResult(challenge.id, view)}
            onRunes={() => setPanel({ ...panel, runes: true })}
            onClose={close}
          />
        ))}
      {panel?.kind === "victory" && (
        <VictoryPanel level={level} xp={xp} next={next} onClose={close} />
      )}
    </main>
  );
}
