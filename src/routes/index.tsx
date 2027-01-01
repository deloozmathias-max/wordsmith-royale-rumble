import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Bot, CalendarDays, Gamepad2, Globe2, Settings2, Sparkles, Swords, Timer, Trophy, Users } from "lucide-react";
import { loadStats, titleFor, type WinStats } from "@/lib/streak";
import { NameField } from "@/components/game/NameField";
import { ShareDialog } from "@/components/game/ShareDialog";
import { Button } from "@/components/ui/button";
import { useChallengeLink } from "@/hooks/use-challenge-link";
import { newSeed } from "@/lib/game/challenge";
import { dailyKey, dailyNumber } from "@/lib/game/daily";
import { usePlayer } from "@/hooks/use-player";
import { validatePlayerName } from "@/lib/game/filter";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Synonym Royale — the 10-player synonym battle" },
      {
        name: "description",
        content: "Find the best English synonym in 20 seconds. Battle 9 bots or real players over 5 rounds and climb the daily leaderboard.",
      },
      { property: "og:title", content: "Synonym Royale — the 10-player synonym battle" },
      {
        property: "og:description",
        content: "Find the best English synonym in 20 seconds. 10 players, 5 rounds, one champion.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const { player, saveName } = usePlayer();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = draft ?? player?.name ?? "";
  const challengeLink = useChallengeLink();
  const [challenge, setChallenge] = useState<{ seed: number; link: string } | null>(null);

  async function checkName() {
    const r = validatePlayerName(name);
    if (!r.ok) {
      setError(r.error);
      return null;
    }
    const taken = await saveName(r.value);
    if (taken) {
      setError(taken);
      return null;
    }
    return r.value;
  }

  async function go(to: "/play/bots" | "/play/online" | "/play/daily") {
    if (await checkName()) navigate({ to });
  }

  async function makeChallenge() {
    const n = await checkName();
    if (!n) return;
    const seed = newSeed();
    setChallenge({ seed, link: challengeLink({ seed, challenger: n }) });
  }

  const [zone, setZone] = useState<"play" | "scores" | "profile" | "rules" | null>(null);
  const [stats, setStats] = useState<WinStats | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastZone = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { setStats(loadStats()); }, []);
  useEffect(() => {
    if (zone) heading.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && zone) {
        setZone(null);
        lastZone.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [zone]);
  const back = () => { setZone(null); lastZone.current?.focus({ preventScroll: true }); };
  const zones = [
    { id: "play", label: "Play", hint: "Enter the arena", icon: Gamepad2 },
    { id: "scores", label: "Leaderboard", hint: "Chase the crown", icon: Trophy },
    { id: "profile", label: "Player & Friends", hint: "Your arcade identity", icon: Users },
    { id: "rules", label: "Rules & Sound", hint: "Get ready to win", icon: Settings2 },
  ] as const;

  return (
    <div className="cabinet-home min-h-screen">
      <main className={`cabinet-world ${zone ? "cabinet-world-close" : ""}`}>
        <div className="cabinet-status"><span className="cabinet-live" /> SYNONYM ROYALE <span>FREE TO PLAY · NO SIGN-UP</span></div>
        <div className={`cabinet-camera ${zone ? "cabinet-camera-close" : ""}`}>
        <div className="cabinet-platform" aria-hidden="true"><div className="cabinet-contact" /><div className="cabinet-floor-reflection" /></div>
        <div className={`cabinet-machine ${zone ? "cabinet-zoomed" : ""}`}>
          <div className="cabinet-side cabinet-side-right" aria-hidden="true"><span>SR · WORD BATTLE</span></div>
          <div className="cabinet-side cabinet-side-left" aria-hidden="true"><span>SYNONYM ROYALE</span></div>
          <div className="cabinet-roof" aria-hidden="true" />
          <div className="cabinet-marquee">
            <p className="kicker">THE WORD BATTLE ARCADE</p>
            <h1>SYNONYM <span>ROYALE</span></h1>
            <div className="cabinet-marquee-line" aria-hidden="true" />
          </div>
          <div className="cabinet-bezel">
            <section className="cabinet-screen" aria-label="Arcade menu">
              <div className="cabinet-scanlines" aria-hidden="true" />
              {!zone ? (
                <div className="cabinet-overview">
                  <p className="kicker text-primary">10 PLAYERS · 5 ROUNDS · ONE CHAMPION</p>
                  <h2 className="mt-5 font-display text-4xl font-extrabold sm:text-5xl">Say it differently.<br /><span className="text-primary">Win it.</span></h2>
                  <p className="mt-3 text-sm text-muted-foreground">Choose a zone. Step into the arcade.</p>
                  <div className="cabinet-zones">
                    {zones.map(({ id, label, hint, icon: Icon }) => (
                      <button key={id} type="button" className={`cabinet-zone cabinet-zone-${id}`} onClick={(event) => { lastZone.current = event.currentTarget; setZone(id); }}>
                        <Icon className="size-7" /><span><strong>{label}</strong><small>{hint}</small></span><ArrowUpRight className="size-4" />
                      </button>
                    ))}
                  </div>
                  <p className="cabinet-insert">YOUR NEXT HIGH SCORE STARTS HERE</p>
                </div>
              ) : (
                <div className="cabinet-detail" key={zone}>
                  <div className="flex items-center justify-between gap-3 border-b border-primary/20 pb-4">
                    <Button variant="ghost" onClick={back}><ArrowLeft /> Back</Button>
                    <span className="kicker text-primary">{zone === "play" ? "SELECT YOUR BATTLE" : zone === "scores" ? "HALL OF FAME" : zone === "profile" ? "PLAYER STATION" : "ARCADE MANUAL"}</span>
                  </div>
                  <h2 ref={heading} tabIndex={-1} className="mt-5 font-display text-3xl font-extrabold outline-hidden">{zones.find((item) => item.id === zone)?.label}</h2>
                  {zone === "play" && <>
                    <div className="mt-5"><NameField initial={name} error={error} onChange={(v) => { setDraft(v); setError(null); }} onUseSuggestion={(v) => { setDraft(v); setError(null); }} /></div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <ModeCard icon={<Bot />} title="Play vs Bots" text="Start instantly against 9 bots." cta="Play now" primary onClick={() => go("/play/bots")} />
                      <ModeCard icon={<Globe2 />} title="Online" text="Real players. Bots fill empty seats." cta="Find a match" onClick={() => go("/play/online")} />
                      <ModeCard icon={<CalendarDays />} title={`Daily Royale #${dailyNumber(dailyKey())}`} text="Same 5 words for everyone. One try." cta="Today's challenge" onClick={() => go("/play/daily")} />
                      <ModeCard icon={<Swords />} title="Challenge a Friend" text="Same words, same bots. Who wins?" cta="Create a link" onClick={makeChallenge} />
                    </div>
                  </>}
                  {zone === "scores" && <div className="mt-5 grid gap-3">
                    <p className="mb-2 text-muted-foreground">Pick a leaderboard and find your place among the word masters.</p>
                    {([{ period: "all", label: "All-Time", hint: "Every game. Every point." }, { period: "weekly", label: "Weekly", hint: "This week's champions." }, { period: "daily", label: "Today", hint: "Today's highest scores." }, { period: "royale", label: "Daily Royale", hint: "Same words. A fair fight." }] as const).map((item) => <Button key={item.period} asChild variant="arena" className="h-auto justify-between whitespace-normal p-4 text-left"><Link to="/leaderboard" search={{ period: item.period }}><span><strong className="block text-lg">{item.label}</strong><small className="font-normal text-muted-foreground">{item.hint}</small></span><Trophy /></Link></Button>)}
                  </div>}
                  {zone === "profile" && <div className="mt-5 grid gap-5">
                    <NameField initial={name} error={error} onChange={(v) => { setDraft(v); setError(null); }} onUseSuggestion={(v) => { setDraft(v); setError(null); }} />
                    <Button variant="hero" onClick={async () => { if (await checkName()) setZone("play"); }}>Save name & choose a game</Button>
                    {stats && <div className="rounded-xl border border-gold/30 bg-gold/5 p-5"><p className="kicker text-gold">{titleFor(stats.wins).name}</p><p className="mt-2 font-display text-xl font-bold">{stats.wins} wins · {stats.streak} win streak</p><p className="mt-1 text-sm text-muted-foreground">Best streak: {stats.best} · Saved on this device</p></div>}
                    <Button asChild variant="arena" size="xl"><Link to="/friends"><Users /> Find & challenge friends <ArrowUpRight /></Link></Button>
                  </div>}
                  {zone === "rules" && <div className="mt-5 grid gap-3">
                    <Rule icon={<Timer />} title="Beat the clock" text="10 players. 5 rounds. You have 20 seconds to type one English synonym each round." />
                    <Rule icon={<Trophy />} title="Quality counts" text="Perfect: 30 points. Good: 20. Fair: 10. Off-target: 0." />
                    <Rule icon={<Sparkles />} title="Find something special" text="A unique answer earns +10. Find the secret Golden Synonym for another +15!" />
                    <Rule icon={<Settings2 />} title="Sound & fullscreen" text="Use the music and fullscreen buttons in the bottom-right corner. Music softens under game sounds." />
                    <Button variant="hero" onClick={() => setZone("play")}><Gamepad2 /> Ready? Let's play</Button>
                  </div>}
                </div>
              )}
            </section>
          </div>
          <div className="cabinet-deck" aria-hidden="true"><div className="cabinet-stick"><i /></div><div className="cabinet-deck-buttons"><i /><i /><i /></div><span>PLAYER ONE</span></div>
          <div className="cabinet-base" aria-hidden="true"><div className="cabinet-speaker" /><span>WORDS ARE YOUR WEAPON</span><div className="cabinet-coin"><i />FREE PLAY</div></div>
          <div className="cabinet-plinth" aria-hidden="true" />
        </div>
        </div>
        <p className="cabinet-help">{zone ? "BACK TO EXPLORE · ESC TO RETURN" : "CLICK A ZONE TO ZOOM IN"}</p>
      </main>
      <ShareDialog open={!!challenge} onOpenChange={(o) => !o && setChallenge(null)} title="Challenge a Friend" description="Send this link. Your friend plays the same 5 words against the same 9 bots — then compare scores." text={challenge?.link ?? ""}>
        <Button variant="arena" onClick={() => challenge && navigate({ to: "/play/bots", search: { seed: challenge.seed } })}><Bot /> Play these words now</Button>
      </ShareDialog>
    </div>
  );
}

function ModeCard(props: { icon: React.ReactNode; title: string; text: string; cta: string; primary?: boolean; onClick: () => void }) {
  return <button type="button" onClick={props.onClick} className={`cabinet-mode ${props.primary ? "cabinet-mode-primary" : ""}`}>
    <span className="flex items-center gap-2 font-display text-lg font-bold">{props.icon}{props.title}</span>
    <span className="text-sm opacity-75">{props.text}</span>
    <span className="mt-2 text-sm font-bold">{props.cta} →</span>
  </button>;
}

function Rule({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="flex items-start gap-3 rounded-xl border border-primary/15 bg-surface/70 p-4"><span className="mt-1 shrink-0 text-primary">{icon}</span><div><h3 className="font-display text-lg font-bold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{text}</p></div></div>;
}
