import { useEffect, useRef, type CSSProperties } from "react";

/** Decorative only: no React renders per frame and no game-state writes. */
function NeonCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !ctx) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 1, height = 1, frame = 0, previous = 0, time = 0;
    let energy = "calm";
    let colors = ["#6cf5df", "#a27bff", "#ff5874"];
    const stars = Array.from({ length: window.innerWidth < 640 ? 65 : 130 }, (_, i) => ({
      x: Math.sin(i * 137.5) * 1.7, y: Math.cos(i * 73.7) * 1.1,
      z: .2 + ((i * 37) % 100) / 100 * 2,
    }));
    const readEnergy = () => { energy = document.documentElement.dataset["arenaEnergy"] ?? "calm"; };
    const observer = new MutationObserver(readEnergy);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-arena-energy"] });
    const resize = () => {
      width = window.innerWidth; height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const css = getComputedStyle(document.documentElement);
      colors = ["--arena-cyan", "--arena-violet", "--destructive"].map((name) => css.getPropertyValue(name).trim());
    };
    const draw = (now: number) => {
      frame = 0;
      const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
      previous = now;
      if (!motion.matches) time += dt;
      ctx.clearRect(0, 0, width, height);
      const tone = colors[energy === "danger" ? 2 : energy === "combo" ? 1 : 0] ?? "#6cf5df";
      const cx = width / 2, cy = height * .44;
      const radius = Math.min(width * .23, 235) * (1 + Math.sin(time * .85) * .035);
      const glow = ctx.createRadialGradient(cx, cy, radius * .35, cx, cy, radius * 1.7);
      glow.addColorStop(0, tone); glow.addColorStop(1, "transparent");
      ctx.globalAlpha = energy === "calm" ? .07 : .14;
      ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = tone;
      for (let ring = 0; ring < 3; ring++) {
        ctx.globalAlpha = .13 - ring * .025;
        ctx.lineWidth = ring === 0 ? 2 : 1;
        ctx.beginPath(); ctx.ellipse(cx, cy, radius + ring * 16, radius * .68 + ring * 12, Math.sin(time * .2) * .12, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.lineWidth = 1;
      for (let wave = 0; wave < 4; wave++) {
        ctx.globalAlpha = .1 + wave * .025;
        ctx.beginPath();
        for (let x = 0; x <= width; x += 14) {
          const y = height * .55 + Math.sin(x / width * Math.PI * 3 + time * .6 + wave * .7) * (14 + wave * 8) + wave * 11;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = tone;
      const speed = energy === "combo" ? .36 : energy === "danger" ? .42 : .18;
      for (const star of stars) {
        const oldZ = star.z;
        if (!motion.matches) star.z -= dt * speed;
        if (star.z < .18) star.z = 2.2;
        const x = cx + star.x / star.z * width * .42;
        const y = cy + star.y / star.z * height * .42;
        if (x < 0 || y < 0 || x > width || y > height) continue;
        ctx.globalAlpha = Math.min(.65, .55 / star.z);
        ctx.beginPath(); ctx.arc(x, y, Math.min(2.4, 1.1 / star.z), 0, Math.PI * 2); ctx.fill();
        if (star.z < .8 && oldZ >= star.z && !motion.matches) {
          ctx.beginPath(); ctx.moveTo(cx + star.x / (star.z + .045) * width * .42, cy + star.y / (star.z + .045) * height * .42); ctx.lineTo(x, y); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      if (!motion.matches && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const restart = () => { cancelAnimationFrame(frame); previous = 0; if (!document.hidden) frame = requestAnimationFrame(draw); };
    resize(); readEnergy(); restart();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", restart);
    motion.addEventListener("change", restart);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener("resize", resize); document.removeEventListener("visibilitychange", restart); motion.removeEventListener("change", restart); };
  }, []);
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active: HTMLElement | null = null, frame = 0, x = 0, y = 0;
    const reset = () => {
      if (active) for (const name of ["--tilt-x", "--tilt-y", "--shine-x", "--shine-y"]) active.style.removeProperty(name);
      active = null;
    };
    const move = (event: PointerEvent) => {
      if (!fine.matches || reduced.matches || event.pointerType !== "mouse") { reset(); return; }
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(".arcade-player, .cabinet-zone, .cabinet-mode, .cabinet-machine") : null;
      if (target !== active) { reset(); active = target; }
      if (!active) return;
      const box = active.getBoundingClientRect();
      x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
      y = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        if (!active) return;
        active.style.setProperty("--tilt-x", `${(0.5 - y) * 6}deg`);
        active.style.setProperty("--tilt-y", `${(x - 0.5) * 8}deg`);
        active.style.setProperty("--shine-x", `${x * 100}%`);
        active.style.setProperty("--shine-y", `${y * 100}%`);
      });
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", reset);
    window.addEventListener("blur", reset);
    reduced.addEventListener("change", reset);
    return () => { cancelAnimationFrame(frame); reset(); document.removeEventListener("pointermove", move); document.removeEventListener("pointerleave", reset); window.removeEventListener("blur", reset); reduced.removeEventListener("change", reset); };
  }, []);
  return <canvas ref={ref} className="neon-canvas" aria-hidden="true" />;
}

/** Perspective scenery with a bounded decorative Canvas layer. */
export function ArenaScene() {
  return (
    <div className="arcade-scene" aria-hidden="true">
      <NeonCanvas />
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
      <div className="burst-flash" />
      <div className="burst-rings"><i /><i /><i /></div>
      {Array.from({ length: celebration ? 56 : golden ? 44 : 30 }, (_, i) => (
        <i className="burst-particle" key={i} style={{
          "--dx": `${Math.cos(i * 2.4) * (90 + (i % 5) * 28)}px`,
          "--dy": `${Math.sin(i * 2.4) * 110 - 80}px`,
          "--spin": `${i * 71}deg`,
          "--delay": `${(i % 4) * 35}ms`,
          "--rain-x": `${Math.sin(i * 2.4) * 380}px`,
        } as CSSProperties} />
      ))}
      <div className="score-popups">
        {labels.map((label, i) => <span key={label} style={{ animationDelay: `${i * 160}ms` }}>{label}</span>)}
      </div>
    </div>
  );
}

export function ComboSparks() {
  return <div className="combo-sparks" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--spark-i": i, left: `${i * 10 + 4}%`, animationDelay: `${-i * .23}s` } as CSSProperties} />)}</div>;
}