// Win streak and unlockable retro titles, kept on the player's device.
import { safeStorage } from "./safe-storage";

const KEY = "sr.winStats";
export type WinStats = { wins: number; streak: number; best: number; games: number };

export const TITLES = [
  { wins: 0, name: "Novice" },
  { wins: 3, name: "Rhymer" },
  { wins: 10, name: "Wordsmith" },
  { wins: 25, name: "Grand Scholar" },
  { wins: 50, name: "Lord of Words" },
] as const;

export function titleFor(wins: number) {
  let t: (typeof TITLES)[number] = TITLES[0];
  for (const x of TITLES) if (wins >= x.wins) t = x;
  const next = TITLES.find((x) => x.wins > wins) ?? null;
  return { name: t.name, next };
}

/** A win is finishing 1st; anything else resets the streak. */
export function applyResult(s: WinStats, won: boolean): WinStats {
  const streak = won ? s.streak + 1 : 0;
  return { wins: s.wins + (won ? 1 : 0), streak, best: Math.max(s.best, streak), games: s.games + 1 };
}

export function loadStats(): WinStats {
  try {
    const v = JSON.parse(safeStorage.get(KEY) ?? "") as Partial<WinStats>;
    return { wins: Number(v.wins) || 0, streak: Number(v.streak) || 0, best: Number(v.best) || 0, games: Number(v.games) || 0 };
  } catch {
    return { wins: 0, streak: 0, best: 0, games: 0 };
  }
}

export function recordResult(won: boolean): WinStats {
  const next = applyResult(loadStats(), won);
  safeStorage.set(KEY, JSON.stringify(next));
  return next;
}
