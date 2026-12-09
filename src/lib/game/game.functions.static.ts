// Stand-in for game.functions in the static build (CrazyGames, itch.io, GitHub Pages).
// It calls the live game server through the public /api/public/game/$fn route, so online
// play works there too; if the server can't be reached, calls reject and the app falls
// back to offline mode.
import type * as real from "./game.functions";
export type { LeaderboardRow, LobbyAnswer, FriendRow, MyRank } from "./game.functions";

const ORIGIN = "https://wordsmith-royale-rumble.lovable.app";

function call<K extends keyof typeof real>(name: K): (typeof real)[K] {
  const fn = async (opts?: { data?: unknown }) => {
    const res = await fetch(`${ORIGIN}/api/public/game/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: opts?.data }),
    });
    const json = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string };
    if (!res.ok) throw new Error(json.error ?? "Game server unavailable");
    return json.result;
  };
  return fn as unknown as (typeof real)[K];
}

export const registerPlayer = call("registerPlayer");
export const getServerTime = call("getServerTime");
export const judgeSynonym = call("judgeSynonym");
export const startBotsGame = call("startBotsGame");
export const submitBotsGame = call("submitBotsGame");
export const joinMatchmaking = call("joinMatchmaking");
export const leaveLobby = call("leaveLobby");
export const startLobby = call("startLobby");
export const submitOnlineAnswer = call("submitOnlineAnswer");
export const finishOnlineGame = call("finishOnlineGame");
export const getLeaderboard = call("getLeaderboard");
export const getMyRank = call("getMyRank");
export const getLobbyState = call("getLobbyState");
export const claimName = call("claimName");
export const searchPlayers = call("searchPlayers");
export const listFriends = call("listFriends");
export const setFriend = call("setFriend");
