import type { CSSProperties } from "react";

/** CSS-only scenery: deterministic markup, no graphics dependencies or animation loop. */
export function ArenaScene() {
  return (
    <div className="arcade-scene" aria-hidden="true">
      <div className="arcade-orb" />
      <div className="arcade-horizon" />
      <div className="arcade-orbits"><i /><i /><i /></div>
      <div className="arcade-beams"><i /><i /></div>
      <div className="arcade-crystals">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} style={{ left: `${i % 2 ? 88 - i : 4 + i}%`, top: `${18 + i * 11}%`, animationDelay: `${-i * 1.3}s` }}><i /><i /><i /></span>
        ))}
      </div>
      <div className="arcade-floor-wrap"><div className="arcade-floor" /></div>
      <div className="arcade-pillars">
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} style={{ "--i": i, "--side": i % 2 ? 1 : -1 } as CSSProperties} />
        ))}
      </div>
      {Array.from({ length: 18 }, (_, i) => (
        <i className="arcade-mote" key={i} style={{ left: `${(i * 37 + 7) % 100}%`, top: `${(i * 23 + 11) % 85}%`, animationDelay: `${-i * 0.7}s` }} />
      ))}
      <div className="arcade-vignette" />
    </div>
  );
}

/** One finite burst. Score labels come only from accepted answers or closed rounds. */
export function ScoreBurst({ labels = [], golden = false, celebration = false }: {
  labels?: string[];
  golden?: boolean;
  celebration?: boolean;
}) {
  return (
    <div className={`score-burst ${golden ? "score-burst-gold" : ""} ${celebration ? "score-burst-celebration" : ""}`} aria-hidden="true">
      {Array.from({ length: celebration ? 36 : 20 }, (_, i) => (
        <i className="burst-particle" key={i} style={{
          "--dx": `${Math.cos(i * 2.4) * (90 + (i % 5) * 28)}px`,
          "--dy": `${Math.sin(i * 2.4) * 110 - 80}px`,
          "--spin": `${i * 71}deg`,
          "--delay": `${(i % 4) * 35}ms`,
        } as CSSProperties} />
      ))}
      <div className="score-popups">
        {labels.map((label, i) => <span key={label} style={{ animationDelay: `${i * 160}ms` }}>{label}</span>)}
      </div>
    </div>
  );
}