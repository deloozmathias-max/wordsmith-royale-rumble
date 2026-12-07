import { createFileRoute } from "@tanstack/react-router";
import { impl, type ImplName } from "@/lib/game/game.server";

// Public JSON door to the game server for the static build (CrazyGames, itch.io), which
// can't use server functions. Every action that acts for a player checks its secret key.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export const Route = createFileRoute("/api/public/game/$fn")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request, params }) => {
        const name = params.fn as ImplName;
        if (!Object.prototype.hasOwnProperty.call(impl, name)) {
          return Response.json({ error: "Unknown action" }, { status: 404, headers: CORS });
        }
        try {
          const body = (await request.json().catch(() => ({}))) as { data?: unknown };
          const fn = impl[name] as { v: (d: unknown) => unknown; h: (a: { data: unknown }) => unknown };
          const result = await fn.h({ data: fn.v(body.data) });
          return Response.json({ result: result ?? null }, { headers: CORS });
        } catch (e) {
          return Response.json({ error: e instanceof Error ? e.message : "Request failed" }, { status: 400, headers: CORS });
        }
      },
    },
  },
});
