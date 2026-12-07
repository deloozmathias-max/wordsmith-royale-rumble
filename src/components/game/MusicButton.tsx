import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { music } from "@/lib/music";

export function MusicButton() {
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    setMuted(music.isMuted());
    const unlock = () => music.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    const off = music.subscribe(setMuted);
    return () => {
      off();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  const label = muted ? "Unmute music" : "Mute music";
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[calc(max(1rem,env(safe-area-inset-right))+3rem)] z-50 size-10 bg-background text-foreground"
      aria-label={label}
      title={label}
      aria-pressed={muted}
      onClick={() => {
        music.unlock();
        music.setMuted(!muted);
      }}
    >
      {muted ? <VolumeX /> : <Volume2 />}
    </Button>
  );
}
