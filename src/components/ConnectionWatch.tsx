import { convex } from "@/lib/convex";
import { hasUnsavedTyping, reloadOnce } from "@/lib/recover";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * Keeps Shine connected without anyone pressing refresh. After a laptop sleeps or the network drops,
 * the live connection can take long to come back on its own: a thin bar says Shine is reconnecting,
 * and if it is still down when you come back to the tab (or the network returns) Shine reloads itself,
 * unless you are in the middle of typing, when the bar offers the reload instead.
 */
export function ConnectionWatch() {
  const [down, setDown] = useState(false);
  const downSince = useRef<number | null>(null);

  useEffect(() => {
    let showTimer: number | undefined;
    const check = () => {
      const s = convex.connectionState();
      if (s.isWebSocketConnected || !s.hasEverConnected) {
        downSince.current = null;
        window.clearTimeout(showTimer);
        showTimer = undefined;
        setDown(false);
      } else if (downSince.current === null) {
        downSince.current = Date.now();
        // short blips stay invisible
        showTimer = window.setTimeout(() => setDown(true), 4000);
      }
    };
    const unsub = convex.subscribeToConnectionState(check);
    // back at the tab, or the network came back: still down for a while means the connection is stuck
    const wake = () => {
      check();
      if (document.visibilityState !== "visible" || downSince.current === null) return;
      if (Date.now() - downSince.current > 20_000 && navigator.onLine && !hasUnsavedTyping()) reloadOnce("connection stuck");
    };
    const poll = window.setInterval(wake, 15_000);
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      unsub();
      window.clearInterval(poll);
      window.clearTimeout(showTimer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  if (!down) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[100] flex justify-center p-2 pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border-[1.5px] border-[var(--sticker-border)] bg-card px-4 py-1.5 text-xs font-semibold shadow-lg">
        <Loader2 className="size-3.5 animate-spin text-primary" />
        {navigator.onLine ? "Reconnecting to Shine…" : "You're offline. Shine reconnects when the network is back."}
        {navigator.onLine && (
          <button onClick={() => window.location.reload()} className="ml-1 rounded-full bg-primary px-2.5 py-0.5 text-primary-foreground">
            Reload
          </button>
        )}
      </div>
    </div>
  );
}
