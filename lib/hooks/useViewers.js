"use client";

import { useEffect, useState } from "react";

// How many devices have the site open right now. Each visible page pings
// /api/viewers every 45s (one device counts once, however many tabs); hidden
// tabs stop pinging and drop off after ~100s. No realtime presence, so a big
// crowd can't push Supabase past its realtime limits and drop live scores.

const PING_MS = 45_000;

export function useViewers() {
  const [count, setCount] = useState(null);

  useEffect(() => {
    let alive = true;
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/viewers", { method: "POST" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && setCount(d.count))
        .catch(() => {});
    };
    const first = setTimeout(ping, 1500); // after the page has settled
    const timer = setInterval(ping, PING_MS);
    const onVisible = () => document.visibilityState === "visible" && ping();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return count;
}
