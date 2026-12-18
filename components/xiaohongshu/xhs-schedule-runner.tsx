"use client";

import { useEffect } from "react";

export function XhsScheduleRunner() {
  useEffect(() => {
    let alive = true, busy = false, enabled = true;
    async function tick() {
      if (!alive || !enabled || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/xiaohongshu/schedules", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: '{"action":"tick"}',
          signal: AbortSignal.timeout(130000),
        });
        if (response.status === 403) enabled = false;
        if (response.ok) {
          const result = await response.json();
          if (result.data?.changed && alive) window.dispatchEvent(new Event("mxpage:xhs-schedules"));
        }
      } catch { /* The next tick checks the durable queue again. */ }
      finally { busy = false; }
    }
    const first = window.setTimeout(tick, 2000);
    const interval = window.setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    return () => { alive = false; clearTimeout(first); clearInterval(interval); window.removeEventListener("focus", tick); };
  }, []);
  return null;
}
