import { createServerFn } from "@tanstack/react-start";
import { impl } from "./game.server";

export type { LeaderboardRow, MyRank, LobbyAnswer, FriendRow } from "./game.server";
type In<K extends keyof typeof impl> = Parameters<(typeof impl)[K]["v"]>[0];

export const registerPlayer = createServerFn({ method: "POST" }).handler(() => impl.registerPlayer.h({ data: undefined }));
export const getServerTime = createServerFn({ method: "GET" }).handler(() => impl.getServerTime.h({ data: undefined }));
export const judgeSynonym = createServerFn({ method: "POST" })
  .inputValidator((d: In<"judgeSynonym">) => d)
  .handler(({ data }) => impl.judgeSynonym.h({ data: impl.judgeSynonym.v(data) }));
export const startBotsGame = createServerFn({ method: "POST" })
  .inputValidator((d: In<"startBotsGame">) => d)
  .handler(({ data }) => impl.startBotsGame.h({ data: impl.startBotsGame.v(data) }));
export const submitBotsGame = createServerFn({ method: "POST" })
  .inputValidator((d: In<"submitBotsGame">) => d)
  .handler(({ data }) => impl.submitBotsGame.h({ data: impl.submitBotsGame.v(data) }));
export const joinMatchmaking = createServerFn({ method: "POST" })
  .inputValidator((d: In<"joinMatchmaking">) => d)
  .handler(({ data }) => impl.joinMatchmaking.h({ data: impl.joinMatchmaking.v(data) }));
export const leaveLobby = createServerFn({ method: "POST" })
  .inputValidator((d: In<"leaveLobby">) => d)
  .handler(({ data }) => impl.leaveLobby.h({ data: impl.leaveLobby.v(data) }));
export const startLobby = createServerFn({ method: "POST" })
  .inputValidator((d: In<"startLobby">) => d)
  .handler(({ data }) => impl.startLobby.h({ data: impl.startLobby.v(data) }));
export const submitOnlineAnswer = createServerFn({ method: "POST" })
  .inputValidator((d: In<"submitOnlineAnswer">) => d)
  .handler(({ data }) => impl.submitOnlineAnswer.h({ data: impl.submitOnlineAnswer.v(data) }));
export const finishOnlineGame = createServerFn({ method: "POST" })
  .inputValidator((d: In<"finishOnlineGame">) => d)
  .handler(({ data }) => impl.finishOnlineGame.h({ data: impl.finishOnlineGame.v(data) }));
export const getLeaderboard = createServerFn({ method: "GET" })
  .inputValidator((d: In<"getLeaderboard">) => d)
  .handler(({ data }) => impl.getLeaderboard.h({ data: impl.getLeaderboard.v(data) }));
export const getMyRank = createServerFn({ method: "GET" })
  .inputValidator((d: In<"getMyRank">) => d)
  .handler(({ data }) => impl.getMyRank.h({ data: impl.getMyRank.v(data) }));
export const getLobbyState = createServerFn({ method: "POST" })
  .inputValidator((d: In<"getLobbyState">) => d)
  .handler(({ data }) => impl.getLobbyState.h({ data: impl.getLobbyState.v(data) }));
export const claimName = createServerFn({ method: "POST" })
  .inputValidator((d: In<"claimName">) => d)
  .handler(({ data }) => impl.claimName.h({ data: impl.claimName.v(data) }));
export const searchPlayers = createServerFn({ method: "POST" })
  .inputValidator((d: In<"searchPlayers">) => d)
  .handler(({ data }) => impl.searchPlayers.h({ data: impl.searchPlayers.v(data) }));
export const listFriends = createServerFn({ method: "POST" })
  .inputValidator((d: In<"listFriends">) => d)
  .handler(({ data }) => impl.listFriends.h({ data: impl.listFriends.v(data) }));
export const setFriend = createServerFn({ method: "POST" })
  .inputValidator((d: In<"setFriend">) => d)
  .handler(({ data }) => impl.setFriend.h({ data: impl.setFriend.v(data) }));
