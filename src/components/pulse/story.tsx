"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardData } from "@/lib/pulse/data";
import { Bars, Columns, fmtDate, pct } from "./charts";

const SECONDS = 7;

/** The first sentences of a text, so a slide never turns into a wall. */
function lead(text: string, max = 230): string {
  const sentences = text.replace(/\s+/g, " ").match(/[^.!?]+(?:[.!?](?!\s)[^.!?]*)*[.!?]?\s*/g) ?? [];
  let out = "";
  for (const s of sentences) {
    if (out && out.length + s.length > max) break;
    out += s;
  }
  return out.length > max * 1.4 ? `${out.slice(0, max).trimEnd()}…` : out.trim();
}

/** Slides built from the latest Weekly Review and the prices of that week. */
function slides(data: BoardData, cover: string): React.ReactNode[] {
  const { story, dates, assets, calendar } = data;
  if (!story) return [];
  const end = dates.findLastIndex((d) => d <= story.end);
  const before = dates.findLastIndex((d) => d < story.start);
  const week = (s: string) => {
    const a = assets.find((x) => x.s === s);
    return a && before >= 0 && end > before ? (a.c[end] / a.c[before] - 1) * 100 : null;
  };
  const indexRows = ([["S&P 500", "SPY"], ["Nasdaq-100", "QQQ"], ["Dow", "DIA"], ["Small caps", "IWM"]] as const).flatMap(([name, s]) => {
    const v = week(s);
    return v === null ? [] : ([[name, v]] as [string, number][]);
  });
  const movers = assets.flatMap((a) => {
    const v = week(a.s);
    return v === null ? [] : ([[a.s, v]] as [string, number][]);
  }).sort((a, b) => b[1] - a[1]);
  const ends: Record<string, number> = {};
  const spy = assets.find((a) => a.s === "SPY");
  dates.forEach((d, i) => { if (spy) ends[d.slice(0, 7)] = spy.c[i]; });
  const keys = Object.keys(ends);
  const months = keys.slice(1).map((k, i): [string, number] => [
    new Date(`${k}-15T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
    (ends[k] / ends[keys[i]] - 1) * 100,
  ]).slice(-6);

  const ups = indexRows.filter(([, v]) => v > 0).length;
  const headline = ups === 0 ? "All four index funds fell" : ups === indexRows.length ? "All four index funds rose" : "A mixed week for the indices";
  const upcoming = calendar.filter((e) => e.date > story.end).slice(0, 6);
  const max = (rows: [string, number][]) => Math.max(0.5, ...rows.map(([, v]) => Math.abs(v)));

  const out: React.ReactNode[] = [
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover} alt="" />
      <h3>The week in one story</h3>
      <p>{lead(story.summary)}</p>
    </>,
  ];
  if (indexRows.length) out.push(
    <>
      <span className="eyebrow">THE WEEK IN ONE CHART</span>
      <h3>{headline}</h3>
      <Bars rows={indexRows} max={max(indexRows)} />
      <p>Change from {fmtDate(dates[before], false)} to {fmtDate(dates[end], false)}.</p>
    </>,
  );
  if (movers.length >= 6) {
    const rows = [...movers.slice(0, 3), ...movers.slice(-3)];
    out.push(
      <>
        <span className="eyebrow">BIGGEST MOVES</span>
        <h3>{movers[0][0]} led with {pct(movers[0][1])}</h3>
        <Bars rows={rows} max={max(rows)} />
        <p>The three best and three worst of the assets Alfia follows.</p>
      </>,
    );
  }
  if (months.length) out.push(
    <>
      <span className="eyebrow">THE BIGGER PICTURE</span>
      <h3>Six months of the S&amp;P 500</h3>
      <Columns rows={months} />
      <p>SPY monthly change.</p>
    </>,
  );
  if (story.changed) out.push(
    <>
      <span className="eyebrow">WHAT CHANGED</span>
      <p className="big-text">{lead(story.changed, 320)}</p>
    </>,
  );
  if (story.next) out.push(
    <>
      <span className="eyebrow">WHAT TO WATCH</span>
      <p className="big-text">{lead(story.next, 320)}</p>
    </>,
  );
  if (upcoming.length) out.push(
    <>
      <span className="eyebrow">NEXT ON THE CALENDAR</span>
      <ul className="cal">
        {upcoming.map((e, i) => (
          <li key={i}>
            <b>{fmtDate(e.date, false)}</b>
            <span>{e.text}</span>
          </li>
        ))}
      </ul>
    </>,
  );
  return out;
}

export function Story({ data, cover, onClose }: { data: BoardData; cover: string; onClose: () => void }) {
  const list = slides(data, cover);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const close = useRef<HTMLButtonElement>(null);
  const total = list.length;
  const go = useCallback((i: number) => setAt(Math.max(0, Math.min(total - 1, i))), [total]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    close.current?.focus();
    return () => {
      document.body.style.overflow = "";
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(at + 1);
      if (e.key === "ArrowLeft") go(at - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [at, go, onClose]);

  if (!total) return null;

  return (
    <div className={`story ${paused ? "paused" : ""}`} role="dialog" aria-modal="true" aria-label="Weekly story">
      <div className="bars">
        {list.map((_, k) => (
          <span key={k} className={k < at ? "done" : ""}>
            {k === at && <i onAnimationEnd={() => (at < total - 1 ? go(at + 1) : setPaused(true))} style={{ animationDuration: `${SECONDS}s` }} />}
          </span>
        ))}
      </div>
      <div className="head">
        <span>
          <b>Weekly Review</b> <span className="sub">· week of {fmtDate(data.story!.start, false)}</span>
        </span>
        <span className="actions">
          <button type="button" className="link" onClick={() => setPaused((p) => !p)}>{paused ? "Play" : "Pause"}</button>
          <button type="button" ref={close} className="close" onClick={onClose} aria-label="Close story">×</button>
        </span>
      </div>
      <div
        className="stage"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          go(at + (e.clientX - box.left < box.width / 3 ? -1 : 1));
        }}
      >
        <article className="slide" key={at}>{list[at]}</article>
      </div>
      <div className="nav">
        <button type="button" onClick={() => go(at - 1)} disabled={at === 0}>Previous</button>
        <button type="button" onClick={() => go(at + 1)} disabled={at === total - 1}>Next</button>
      </div>
    </div>
  );
}
