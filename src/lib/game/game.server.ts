import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { judgeAnswer } from "./judge.server";
import { sanitizePlayerName } from "./filter";
import { assertPlayer, createPlayerKey } from "./player-auth.server";
import { LEADERBOARD_PERIODS, dailySeed, isAcceptedDailyKey, type LeaderboardPeriod } from "./daily";
import {
  RESULTS_MS,
  gameEndsAt,
  ROUNDS,
  ROUND_MS,
  MAX_GAME_SCORE,
  botAnswersByRound,
  goldenSynonyms,
  makeBots,
  pickWords,
  scoreGame,
  type Answer,
  type Player,
} from "./engine";

// Plain implementations behind the server functions in game.functions.ts and the
// public /api/public/game/$fn route (used by the static CrazyGames/itch.io build).
function def<I, O, R>(v: (d: I) => O, h: (a: { data: O }) => R) {
  return { v, h };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WAIT_SECONDS = 20;

function assertUuid(v: unknown, label: string): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new Error(`Invalid ${label}`);
  return v;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function readKey(v: unknown): string {
  return typeof v === "string" ? v.slice(0, 64) : "";
}

/** Issues a new player identity with a secret key kept only on the player's device. */
export const registerPlayer = def((d: void) => d, async () => {
  const db = await admin();
  return createPlayerKey(db);
});

export const getServerTime = def((d: void) => d, async () => ({ now: Date.now() }));

/** Rates a synonym (used by Play vs Bots). */
export const judgeSynonym = def((d: { word: string; answer: string }) => {
    if (typeof d?.word !== "string" || typeof d?.answer !== "string") throw new Error("Invalid input");
    return { word: d.word.slice(0, 40), answer: d.answer.slice(0, 60) };
  }, async ({ data }) => judgeAnswer(data.word, data.answer));

// ---- Server-issued vs-bots games --------------------------------------------
// Leaderboard games use a seed chosen by the server and signed into a ticket, so nobody can
// pick easy words or replay a known game. The ticket also proves when the game started.
const MIN_GAME_MS = 100_000;
const MAX_GAME_MS = 2 * 60 * 60_000;

async function hmac(text: string): Promise<string> {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Server misconfigured");
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(`bots-ticket:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(text));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function ticketValid(ticket: string, playerId: string, seed: number): Promise<boolean> {
  const [s, t, sig] = ticket.split(".");
  const issuedAt = Number(t);
  if (Number(s) !== seed || !Number.isFinite(issuedAt) || !sig) return false;
  const age = Date.now() - issuedAt;
  if (age < MIN_GAME_MS || age > MAX_GAME_MS) return false;
  return sig === (await hmac(`${playerId}:${seed}:${issuedAt}`));
}

/** Starts a vs-bots game: the server picks the seed and signs it for this player. */
export const startBotsGame = def((d: { playerId: string; playerKey: string }) => ({
    playerId: assertUuid(d?.playerId, "player"),
    playerKey: readKey(d?.playerKey),
  }), async ({ data }) => {
    await assertPlayer(await admin(), data.playerId, data.playerKey);
    const seed = Math.floor(Math.random() * 2_000_000_000);
    const issuedAt = Date.now();
    return { seed, ticket: `${seed}.${issuedAt}.${await hmac(`${data.playerId}:${seed}:${issuedAt}`)}` };
  });

/** Records a finished vs-bots game. The server replays the game to compute the score. */
export const submitBotsGame = def((d: { playerId: string; playerKey: string; name: string; seed: number; answers: (string | null)[]; ms: (number | null)[]; dailyKey?: string; ticket?: string }) => {
    assertUuid(d?.playerId, "player");
    if (!Number.isInteger(d.seed)) throw new Error("Invalid seed");
    const dailyKey = typeof d.dailyKey === "string" ? d.dailyKey.slice(0, 10) : null;
    if (dailyKey && (!isAcceptedDailyKey(dailyKey) || dailySeed(dailyKey) !== d.seed)) throw new Error("This Daily Royale is over.");
    if (!Array.isArray(d.answers) || d.answers.length !== ROUNDS) throw new Error("Invalid answers");
    return {
      playerId: d.playerId,
      playerKey: readKey(d.playerKey),
      name: String(d.name ?? "").slice(0, 32),
      seed: d.seed,
      answers: d.answers.map((a) => (typeof a === "string" ? a.slice(0, 40) : null)),
      ms: d.ms.map((m) => (typeof m === "number" ? Math.max(0, Math.min(ROUND_MS, Math.round(m))) : 0)),
      dailyKey,
      ticket: typeof d.ticket === "string" ? d.ticket.slice(0, 120) : "",
    };
  }, async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.playerKey);
    const words = pickWords(data.seed);
    const you: Player = { id: data.playerId, name: sanitizePlayerName(data.name), isBot: false };
    const bots = makeBots(data.seed, 9);
    const byRound = botAnswersByRound(data.seed, bots, words) as Record<string, Answer | null>[];
    for (let r = 0; r < ROUNDS; r++) {
      const raw = data.answers[r];
      const word = words[r];
      const slot = byRound[r];
      if (!raw || !word || !slot) continue;
      const j = await judgeAnswer(word, raw);
      slot[you.id] = j.ok ? { answer: j.answer, tier: j.tier, ms: data.ms[r] ?? 0 } : null;
    }
    const { totals } = scoreGame([you, ...bots], byRound, goldenSynonyms(data.seed, words));
    const score = Math.min(MAX_GAME_SCORE, totals[you.id] ?? 0);
    // Daily Royale: only the player's first game of the day counts.
    const gameKey = data.dailyKey ? `daily:${data.playerId}:${data.dailyKey}` : `bots:${data.playerId}:${data.seed}`;
    if (!data.dailyKey) {
      // Only server-issued games that lasted as long as a real game reach the leaderboard
      // (challenge links and offline games use their own seed, so they are not counted).
      if (!(await ticketValid(data.ticket, data.playerId, data.seed))) return { score, counted: false };
      // A real game takes ~2 minutes: count at most one vs-bots game per player per 90s,
      // so scripted submissions cannot farm the leaderboard.
      const since = new Date(Date.now() - 90_000).toISOString();
      const { data: recent } = await db.from("scores").select("id").eq("player_id", data.playerId).eq("mode", "bots").gte("created_at", since).limit(1);
      if (recent && recent.length > 0) return { score, counted: false };
    }
    if (data.dailyKey) {
      const { data: prev } = await db.from("scores").select("score").eq("game_key", gameKey).maybeSingle();
      if (prev) return { score, counted: false };
    }
    await db.from("scores").upsert(
      { game_key: gameKey, player_id: data.playerId, name: you.name, score, mode: data.dailyKey ? "daily" : "bots" },
      { onConflict: "game_key", ignoreDuplicates: true },
    );
    return { score, counted: true };
  });

export const joinMatchmaking = def((d: { playerId: string; playerKey: string; name: string }) => ({
    playerId: assertUuid(d?.playerId, "player"),
    playerKey: readKey(d?.playerKey),
    name: String(d?.name ?? "").slice(0, 32),
  }), async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.playerKey);
    const seed = Math.floor(Math.random() * 2_000_000_000);
    const { data: lobbyId, error } = await db.rpc("join_matchmaking", {
      p_player_id: data.playerId,
      p_name: sanitizePlayerName(data.name),
      p_seed: seed,
      p_words: pickWords(seed),
      p_wait_seconds: WAIT_SECONDS,
    });
    if (error || !lobbyId) {
      console.error(error);
      throw new Error("Could not join a lobby right now. Please try again.");
    }
    return { lobbyId: lobbyId as string, serverNow: Date.now() };
  });

export const leaveLobby = def((d: { lobbyId: string; playerId: string; playerKey: string }) => ({
    lobbyId: assertUuid(d?.lobbyId, "lobby"),
    playerId: assertUuid(d?.playerId, "player"),
    playerKey: readKey(d?.playerKey),
  }), async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.playerKey);
    const { data: lobby } = await db.from("lobbies").select("status").eq("id", data.lobbyId).maybeSingle();
    if (lobby?.status === "waiting") {
      await db.from("lobby_players").delete().eq("lobby_id", data.lobbyId).eq("player_id", data.playerId);
    }
    return { ok: true };
  });

/** Called by any client once the wait time is over: fills the lobby with bots and starts it. */
export const startLobby = def((d: { lobbyId: string; playerId: string; playerKey: string }) => ({
    lobbyId: assertUuid(d?.lobbyId, "lobby"),
    playerId: assertUuid(d?.playerId, "player"),
    playerKey: String(d?.playerKey ?? ""),
  }), async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.playerKey);
    const { data: member } = await db
      .from("lobby_players")
      .select("id")
      .eq("lobby_id", data.lobbyId)
      .eq("player_id", data.playerId)
      .maybeSingle();
    if (!member) throw new Error("Unauthorized");
    const { error } = await db.rpc("start_lobby", { p_lobby: data.lobbyId });
    if (error) console.error(error);
    return { ok: !error };
  });

export const submitOnlineAnswer = def((d: { lobbyId: string; playerId: string; playerKey: string; round: number; answer: string }) => {
    if (!Number.isInteger(d?.round) || d.round < 0 || d.round >= ROUNDS) throw new Error("Invalid round");
    return {
      lobbyId: assertUuid(d.lobbyId, "lobby"),
      playerId: assertUuid(d.playerId, "player"),
      playerKey: readKey(d.playerKey),
      round: d.round,
      answer: String(d.answer ?? "").slice(0, 60),
    };
  }, async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.playerKey);
    const [{ data: lobby }, { data: member }] = await Promise.all([
      db.from("lobbies").select("status, starts_at, words").eq("id", data.lobbyId).maybeSingle(),
      db.from("lobby_players").select("id").eq("lobby_id", data.lobbyId).eq("player_id", data.playerId).maybeSingle(),
    ]);
    if (!lobby || lobby.status !== "playing" || !lobby.starts_at || !member) {
      return { ok: false as const, error: "You're not in this game." };
    }
    const startsAt = new Date(lobby.starts_at).getTime();
    const roundStart = startsAt + data.round * (ROUND_MS + RESULTS_MS);
    const ms = Date.now() - roundStart;
    if (ms < -1_000 || ms > ROUND_MS + 1_500) return { ok: false as const, error: "Time's up for this round." };
    const words = lobby.words as string[];
    const word = words[data.round];
    if (!word) return { ok: false as const, error: "Unknown round." };
    const j = await judgeAnswer(word, data.answer);
    if (!j.ok) return j;
    const { error } = await db.from("answers").insert({
      lobby_id: data.lobbyId,
      player_id: data.playerId,
      round: data.round,
      answer: j.answer,
      tier: j.tier,
      ms: Math.max(0, Math.min(ROUND_MS, ms)),
    });
    if (error) return { ok: false as const, error: "You already answered this round." };
    return { ok: true as const, answer: j.answer, tier: j.tier };
  });

/** Records the final online score, recomputed from stored answers + deterministic bots. */
export const finishOnlineGame = def((d: { lobbyId: string; playerId: string; playerKey: string }) => ({
    lobbyId: assertUuid(d?.lobbyId, "lobby"),
    playerId: assertUuid(d?.playerId, "player"),
    playerKey: readKey(d?.playerKey),
  }), async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.playerKey);
    const [{ data: lobby }, { data: players }, { data: answers }] = await Promise.all([
      db.from("lobbies").select("*").eq("id", data.lobbyId).maybeSingle(),
      db.from("lobby_players").select("player_id, name").eq("lobby_id", data.lobbyId),
      db.from("answers").select("player_id, round, answer, tier, ms").eq("lobby_id", data.lobbyId),
    ]);
    if (!lobby?.starts_at || !players) return { score: 0 };
    const me = players.find((p) => p.player_id === data.playerId);
    if (!me) return { score: 0 };
    const humans: Player[] = players.map((p) => ({ id: p.player_id, name: p.name, isBot: false }));
    const bots = makeBots(lobby.seed, lobby.bot_count);
    const words = lobby.words as string[];
    const byRound = botAnswersByRound(lobby.seed, bots, words) as Record<string, Answer | null>[];
    for (const a of answers ?? []) if (byRound[a.round]) byRound[a.round]![a.player_id] = { answer: a.answer, tier: a.tier, ms: a.ms };
    const { totals } = scoreGame([...humans, ...bots], byRound, goldenSynonyms(lobby.seed, words));
    const score = totals[data.playerId] ?? 0;
    if (Date.now() >= gameEndsAt(new Date(lobby.starts_at).getTime()) - RESULTS_MS) {
      await db.from("scores").upsert(
        { game_key: `online:${data.lobbyId}:${data.playerId}`, player_id: data.playerId, name: me.name, score, mode: "online" },
        { onConflict: "game_key", ignoreDuplicates: true },
      );
    }
    return { score };
  });

export type LeaderboardRow = { player_id: string; name: string; total: number; games: number; best: number };

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

function readPeriod(v: unknown): LeaderboardPeriod {
  return LEADERBOARD_PERIODS.includes(v as LeaderboardPeriod) ? (v as LeaderboardPeriod) : "all";
}

export const getLeaderboard = def((d: { period: LeaderboardPeriod }) => ({ period: readPeriod(d?.period) }), async ({ data }) => {
    let rows: Database["public"]["Functions"]["leaderboard"]["Returns"] | null = null;
    let error: unknown = null;
    try {
      ({ data: rows, error } = await publicClient().rpc("leaderboard", { p_period: data.period }));
    } catch (e) {
      error = e;
    }
    if (error) {
      console.error(error);
      return { rows: [] as LeaderboardRow[], error: "Leaderboard is unavailable right now." };
    }
    return {
      rows: (rows ?? []).map((r) => ({ ...r, total: Number(r.total), games: Number(r.games) })) as LeaderboardRow[],
      error: null as string | null,
    };
  });

export type MyRank = { rank: number; total: number; games: number; best: number; players: number };

/** One player's place in a leaderboard, however far down they are. Null when they have no score there. */
export const getMyRank = def((d: { period: LeaderboardPeriod; playerId: string; key: string }) => ({
    period: readPeriod(d?.period),
    playerId: assertUuid(d?.playerId, "player"),
    key: String(d?.key ?? ""),
  }), async ({ data }): Promise<MyRank | null> => {
    await assertPlayer(await admin(), data.playerId, data.key);
    const { data: rows, error } = await publicClient().rpc("leaderboard_rank", { p_period: data.period, p_player: data.playerId });
    if (error) throw new Error("Rank unavailable");
    const r = rows?.[0];
    if (!r) return null;
    return { rank: Number(r.rank), total: Number(r.total), games: Number(r.games), best: r.best, players: Number(r.players) };
  });

export type LobbyAnswer = { player_id: string; round: number; answer: string; tier: number; ms: number };

/**
 * Lobby state for a verified member of that lobby. Other players' answers for a round
 * that is still open are masked so nobody can copy them before the round ends.
 */
export const getLobbyState = def((d: { lobbyId: string; playerId: string; playerKey: string }) => ({
    lobbyId: assertUuid(d?.lobbyId, "lobby"),
    playerId: assertUuid(d?.playerId, "player"),
    playerKey: readKey(d?.playerKey),
  }), async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.playerKey);
    const [{ data: lobby }, { data: players }, { data: answers }] = await Promise.all([
      db
        .from("lobbies")
        .select("id, status, seed, words, bot_count, fill_at, starts_at")
        .eq("id", data.lobbyId)
        .maybeSingle(),
      db.from("lobby_players").select("player_id, name, joined_at").eq("lobby_id", data.lobbyId).order("joined_at"),
      db.from("answers").select("player_id, round, answer, tier, ms").eq("lobby_id", data.lobbyId),
    ]);
    if (!lobby || !players?.some((p) => p.player_id === data.playerId)) throw new Error("Lobby not found");
    const startsAt = lobby.starts_at ? new Date(lobby.starts_at).getTime() : null;
    const now = Date.now();
    const visible: LobbyAnswer[] = (answers ?? []).map((a) => {
      const roundClosesAt = startsAt === null ? Infinity : startsAt + a.round * (ROUND_MS + RESULTS_MS) + ROUND_MS;
      if (a.player_id === data.playerId || now >= roundClosesAt) return a;
      return { player_id: a.player_id, round: a.round, answer: "", tier: 0, ms: a.ms };
    });
    return { lobby, players, answers: visible };
  });

// ---- Friends & unique names -------------------------------------------------

export type FriendRow = { id: string; name: string; lastSeen: string };
type Auth = { playerId: string; key: string };

function readAuth(d: { playerId?: unknown; key?: unknown }): Auth {
  return { playerId: assertUuid(d?.playerId, "player"), key: readKey(d?.key) };
}

/** Claims a unique name (and marks the player online). Returns the name the player now has. */
export const claimName = def((d: Auth & { name: string }) => ({ ...readAuth(d), name: sanitizePlayerName(String(d?.name ?? "")) }), async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.key);
    const { data: rows, error } = await db.rpc("claim_name", { p_player: data.playerId, p_name: data.name });
    const row = rows?.[0];
    if (error || !row) throw new Error("Could not save your name right now.");
    return { name: row.name, ok: row.ok };
  });

/** Finds players by (the start of) their current name. */
export const searchPlayers = def((d: Auth & { query: string }) => ({
    ...readAuth(d),
    query: String(d?.query ?? "").replace(/[^a-z0-9 _-]/gi, "").trim().slice(0, 16).toLowerCase(),
  }), async ({ data }): Promise<FriendRow[]> => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.key);
    if (data.query.length < 2) return [];
    const { data: rows } = await db
      .from("player_profiles")
      .select("player_id, name, last_seen")
      .like("name_key", `${data.query.replace(/[\\%_]/g, "\\$&")}%`)
      .neq("player_id", data.playerId)
      .order("last_seen", { ascending: false })
      .limit(10);
    return (rows ?? []).map((r) => ({ id: r.player_id, name: r.name, lastSeen: r.last_seen }));
  });

/** Lists the caller's friends with their current names (friends are linked by id, so renames keep them). */
export const listFriends = def((d: Auth) => readAuth(d), async ({ data }): Promise<FriendRow[]> => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.key);
    const { data: links } = await db.from("friendships").select("friend_id").eq("player_id", data.playerId);
    const ids = (links ?? []).map((l) => l.friend_id);
    if (!ids.length) return [];
    const { data: rows } = await db.from("player_profiles").select("player_id, name, last_seen").in("player_id", ids);
    return (rows ?? [])
      .map((r) => ({ id: r.player_id, name: r.name, lastSeen: r.last_seen }))
      .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
  });

export const setFriend = def((d: Auth & { friendId: string; add: boolean }) => ({
    ...readAuth(d),
    friendId: assertUuid(d?.friendId, "friend"),
    add: d?.add === true,
  }), async ({ data }) => {
    const db = await admin();
    await assertPlayer(db, data.playerId, data.key);
    if (data.friendId === data.playerId) throw new Error("You can't add yourself.");
    if (data.add) {
      const { data: exists } = await db.from("player_profiles").select("player_id").eq("player_id", data.friendId).maybeSingle();
      if (!exists) throw new Error("Player not found.");
      await db.from("friendships").upsert({ player_id: data.playerId, friend_id: data.friendId });
    } else {
      await db.from("friendships").delete().eq("player_id", data.playerId).eq("friend_id", data.friendId);
    }
    return { ok: true };
  });

export const impl = { registerPlayer, startBotsGame, getServerTime, judgeSynonym, submitBotsGame, joinMatchmaking, leaveLobby, startLobby, submitOnlineAnswer, finishOnlineGame, getLeaderboard, getMyRank, getLobbyState, claimName, searchPlayers, listFriends, setFriend };
export type ImplName = keyof typeof impl;
