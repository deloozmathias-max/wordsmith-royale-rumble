// CrazyGames SDK v3 bridge. The SDK script is only in the static build's HTML; everywhere
// else (or if it fails) every call is a silent no-op, so the game never crashes.
type SDK = {
  init: () => Promise<void>;
  environment: string;
  game: { gameplayStart: () => void; gameplayStop: () => void };
  ad: { requestAd: (type: "midgame" | "rewarded", cb: { adStarted?: () => void; adFinished?: () => void; adError?: () => void }) => void };
};
let ready: Promise<SDK | null> | null = null;
function sdk(): Promise<SDK | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!ready) {
    const s = (window as unknown as { CrazyGames?: { SDK?: SDK } }).CrazyGames?.SDK;
    ready = s ? s.init().then(() => (s.environment === "disabled" ? null : s)).catch(() => null) : Promise.resolve(null);
  }
  return ready;
}
let playing = false;
export const crazy = {
  start() {
    if (playing) return;
    playing = true;
    void sdk().then((s) => { try { s?.game.gameplayStart(); } catch { /* ignore */ } });
  },
  stop() {
    if (!playing) return;
    playing = false;
    void sdk().then((s) => { try { s?.game.gameplayStop(); } catch { /* ignore */ } });
  },
  /** Shows a short ad between games when on CrazyGames; resolves when done (or right away). */
  async midgame(onStart?: () => void, onEnd?: () => void): Promise<void> {
    const s = await sdk();
    if (!s) return;
    await new Promise<void>((done) => {
      const end = () => { onEnd?.(); done(); };
      try {
        s.ad.requestAd("midgame", { adStarted: () => onStart?.(), adFinished: end, adError: end });
      } catch { end(); }
    });
  },
};
