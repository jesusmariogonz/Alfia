"use client";

import { useEffect, useState } from "react";

type Tally = { vote: "bullish" | "bearish" | null; bullish: number; bearish: number };

/** One vote per browser per day, no account needed. Tapping your choice again removes it. */
export function Poll() {
  const [tally, setTally] = useState<Tally | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/polls/vote")
      .then((r) => (r.ok ? r.json() : null))
      .then((t) => { if (alive && t) setTally(t); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  async function cast(choice: "bullish" | "bearish") {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/polls/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vote: tally?.vote === choice ? null : choice }),
      });
      if (!res.ok) throw new Error();
      setTally(await res.json());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const total = tally ? tally.bullish + tally.bearish : 0;
  const up = total ? Math.round((tally!.bullish / total) * 100) : 0;

  return (
    <div className="panel">
      <p className="fine first">Community opinion, not a signal or a recommendation.</p>
      <div className="vote">
        {(["bullish", "bearish"] as const).map((v) => (
          <button type="button" key={v} className={v} disabled={busy} aria-pressed={tally?.vote === v} onClick={() => cast(v)}>
            {v === "bullish" ? "▲ Bullish" : "▼ Bearish"}
          </button>
        ))}
      </div>
      {total > 0 && (
        <>
          <div className="pollbar">
            <i style={{ width: `${up}%`, background: "var(--up)" }} />
            <i style={{ width: `${100 - up}%`, background: "var(--down)" }} />
          </div>
          <p className="fine">{up}% bullish · {100 - up}% bearish · {total} {total === 1 ? "vote" : "votes"} today</p>
        </>
      )}
      {failed && <p className="fine down" role="alert">Your vote could not be saved. Try again in a moment.</p>}
    </div>
  );
}
