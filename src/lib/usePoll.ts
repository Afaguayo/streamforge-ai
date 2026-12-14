import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "./api";

/** Calls `fn` now and every `ms`; returns the latest data, error and a manual refresh. Never
 * overlaps calls; a refresh during a call re-runs after it. To keep the app idle when it isn't
 * on screen, ticks are skipped while the window is hidden (minimised or in the tray) and run once
 * on return. An unchanged payload keeps the same `data` reference, so it causes no re-render. */
export function usePoll<T>(fn: () => Promise<T>, ms = 2000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const again = useRef(false);
  const alive = useRef(true);
  const lastJson = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    // A refresh asked for mid-call (e.g. right after a user action) runs once that call ends,
    // so it never returns data fetched before the action.
    if (inFlight.current) { again.current = true; return; }
    inFlight.current = true;
    try {
      const r = await fn();
      if (alive.current) {
        // Only re-render when the data actually changed. Many endpoints return the same bytes
        // tick after tick (e.g. an idle job list); skipping those avoids a wasted render.
        const json = JSON.stringify(r);
        if (json !== lastJson.current) {
          lastJson.current = json;
          setData(r);
        }
        setError(null);
      }
    } catch (e) {
      if (alive.current) setError(errorText(e));
    } finally {
      inFlight.current = false;
    }
    if (again.current && alive.current) { again.current = false; void refresh(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    alive.current = true;
    refresh();
    const t = setInterval(() => { if (!document.hidden) void refresh(); }, ms);
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive.current = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, ms]);

  return { data, error, refresh };
}
