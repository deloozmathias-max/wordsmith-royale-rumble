// Looping retro chiptune for the lobby/menus, synthesized with Web Audio (no files).
// Paused during games; the mute choice is remembered. Failures are silent.
import { safeStorage } from "./safe-storage";

const KEY = "sr.musicMuted";
const BPM = 132;
const STEP = 60 / BPM / 2; // eighth notes
// A minor arcade loop: lead melody (0 = rest) and bass roots per bar.
const LEAD = [69, 72, 76, 72, 74, 72, 69, 0, 67, 71, 74, 71, 72, 71, 67, 0, 65, 69, 72, 69, 71, 72, 74, 76, 64, 68, 71, 74, 76, 0, 74, 71];
const BASS = [45, 43, 41, 40];

let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let step = 0;
let next = 0;
let inGame = false;
let unlocked = false;
let muted = safeStorage.get(KEY) === "1";
const listeners = new Set<(m: boolean) => void>();

const hz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function note(n: number, t: number, dur: number, type: OscillatorType, vol: number) {
  if (!ctx || !gain) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(hz(n), t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(gain);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function schedule() {
  if (!ctx) return;
  while (next < ctx.currentTime + 0.2) {
    const i = step % LEAD.length;
    const lead = LEAD[i] ?? 0;
    if (lead) note(lead, next, STEP * 0.9, "square", 0.05);
    if (i % 2 === 0) note((BASS[Math.floor(i / 8) % BASS.length] ?? 45) - 12 * ((i / 2) % 2), next, STEP * 1.6, "triangle", 0.09);
    if (i % 4 === 2) note(96, next, 0.03, "square", 0.02); // hat
    step++;
    next += STEP;
  }
}

function sync() {
  const want = unlocked && !muted && !inGame;
  try {
    if (want && !timer) {
      if (!ctx) {
        const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!C) return;
        ctx = new C();
        gain = ctx.createGain();
        gain.gain.value = 0.6;
        gain.connect(ctx.destination);
      }
      void ctx.resume();
      next = ctx.currentTime + 0.05;
      timer = setInterval(schedule, 50);
    } else if (!want && timer) {
      clearInterval(timer);
      timer = null;
    }
  } catch {
    /* ignore */
  }
}

export const music = {
  /** Browsers only allow sound after a tap/click/key. */
  unlock() {
    if (unlocked) return;
    unlocked = true;
    sync();
  },
  setInGame(v: boolean) {
    inGame = v;
    sync();
  },
  isMuted: () => muted,
  setMuted(v: boolean) {
    muted = v;
    safeStorage.set(KEY, v ? "1" : "0");
    listeners.forEach((l) => l(v));
    sync();
  },
  subscribe(l: (m: boolean) => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
