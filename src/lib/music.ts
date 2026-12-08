// Looping retro chiptune for the lobby/menus, synthesized with Web Audio (no files).
// Keeps playing during games at a lower volume and ducks under sound effects; the mute choice is remembered. Failures are silent.
import { safeStorage } from "./safe-storage";

const KEY = "sr.musicMuted";
const BPM = 132;
const STEP = 60 / BPM / 2; // eighth notes
// A minor arcade loop: lead melody (0 = rest) and bass roots per bar.
const LEAD = [69, 72, 76, 72, 74, 72, 69, 0, 67, 71, 74, 71, 72, 71, 67, 0, 65, 69, 72, 69, 71, 72, 74, 76, 64, 68, 71, 74, 76, 0, 74, 71];
const BASS = [45, 43, 41, 40];
// Sparkly counter-melody an octave up (0 = rest), played on off-beats.
const ARP = [81, 0, 84, 0, 79, 0, 83, 0, 77, 0, 81, 0, 76, 0, 80, 0];
const MENU_VOL = 0.6;
const GAME_VOL = 0.3;
const DUCK_VOL = 0.08;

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
    if (i % 8 === 0) note(36, next, 0.12, "sine", 0.18); // kick
    const arp = ARP[i % ARP.length] ?? 0;
    if (arp && i % 2 === 1) note(arp, next, STEP * 0.5, "triangle", 0.025);
    step++;
    next += STEP;
  }
}

function level() {
  return inGame ? GAME_VOL : MENU_VOL;
}

function sync() {
  const want = unlocked && !muted;
  try {
    if (want && !timer) {
      if (!ctx) {
        const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!C) return;
        ctx = new C();
        gain = ctx.createGain();
        gain.gain.value = inGame ? GAME_VOL : MENU_VOL;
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
    try {
      if (ctx && gain) gain.gain.setTargetAtTime(level(), ctx.currentTime, 0.2);
    } catch {
      /* ignore */
    }
    sync();
  },
  /** Briefly lowers the music so a sound effect stands out. */
  duck(seconds = 0.35) {
    if (!ctx || !gain || !timer) return;
    try {
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(DUCK_VOL, t, 0.02);
      gain.gain.setTargetAtTime(level(), t + seconds, 0.15);
    } catch {
      /* ignore */
    }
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
