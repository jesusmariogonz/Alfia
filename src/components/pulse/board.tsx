"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type { BoardData } from "@/lib/pulse/data";
import { Area, Columns, fmtDate, Gauge, level, Lines, pct, riskLevel, RISK_LEVELS } from "./charts";
import { AssetSheet } from "./asset-sheet";
import { Story } from "./story";
import { Poll } from "./poll";
import { LazySmart } from "./lazy-smart";
import "./pulse.css";

const PERIODS: [string, number, number][] = [["1D", 1, 3], ["1W", 5, 6], ["1M", 21, 12], ["1Y", 252, 45]];
const SECTIONS: [string, string][] = [["overview", "Overview"], ["indices", "Indices"], ["what-mattered", "What mattered"], ["heatmap", "Heatmap"], ["chart-smart", "Chart Smart"], ["pulse", "Notes"], ["calendar", "Calendar"], ["news", "News"], ["vote", "Vote"]];
const ICONS = [
  <path key="a" d="M4 30l8-14 8 12 8-16 12 18" stroke="var(--green)" />,
  <path key="b" d="M4 34c8-2 10-18 18-18s8 8 18-8" stroke="var(--spy)" />,
  <path key="c" d="M5 38h34M9 36V26m13 10V18m13 18V7" stroke="var(--gold)" />,
];
const CALENDAR_COLOR = { data: "var(--spy)", mexico: "var(--green)", earnings: "var(--gold)" };

/** Colour of a heatmap tile: darker the further the change is from zero. */
function tone(v: number, cap: number) {
  const t = Math.min(1, Math.abs(v) / cap);
  const base = [36, 50, 52];
  const to = v >= 0 ? [20, 128, 78] : [170, 52, 66];
  return `rgb(${base.map((b, i) => Math.round(b + (to[i] - b) * t)).join(",")})`;
}

const Paragraphs = ({ list }: { list: string[] }) => list.map((p, i) => <p key={i}>{p}</p>);

export function PulseBoard({ data, symbols, publicShell }: { data: BoardData; symbols: { symbol: string; name: string }[]; publicShell: boolean }) {
  const { dates, assets, indices, risk, sentiment, regime, summary, featured, pulse, calendar, news } = data;
  const last = dates.length - 1;
  const [back, setBack] = useState(0);
  const [period, setPeriod] = useState(PERIODS[0]);
  const [open, setOpen] = useState<string | null>(null);
  const [story, setStory] = useState(false);
  const [shown, setShown] = useState(6);
  const closeSheet = useCallback(() => setOpen(null), []);
  const closeStory = useCallback(() => setStory(false), []);

  const now = last - back;
  const date = dates[now];
  const change = (c: number[], n: number, end = now) => (c[end] / c[Math.max(0, end - n)] - 1) * 100;

  // Risk history has its own dates: show the last score on or before the chosen day.
  const history = risk?.history ?? [];
  const at = date ? Math.max(0, history.findLastIndex((h) => h.date <= date)) : history.length - 1;
  const score = back === 0 ? risk?.score : history[at]?.score;
  const previous = history[at - 1]?.score;

  // The latest month with enough sessions to be worth comparing.
  const month = dates[last]?.slice(0, 7);
  const monthStart = dates.findIndex((d) => d.startsWith(month ?? "-")) - 1;
  const funds = monthStart < 0 ? [] : ["SPY", "QQQ", "DIA", "IWM"].flatMap((s) => {
    const a = assets.find((x) => x.s === s);
    return a ? ([[s, (a.c[last] / a.c[monthStart] - 1) * 100]] as [string, number][]) : [];
  });
  const monthName = month ? new Date(`${month}-15T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }) : "";
  const focus = assets.find((a) => a.s === featured?.symbol);
  const days = [...new Set(calendar.map((e) => e.date))];
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

  return (
    <div className="pb">
      <nav className={`jump ${publicShell ? "under-navbar" : ""}`} aria-label="Sections">
        {SECTIONS.map(([id, name]) => (
          <a key={id} href={`#${id}`}>{name}</a>
        ))}
      </nav>

      <div className="hero">
        <span className="kicker">Market pulse · {today}</span>
        <h1>What happened. What changed. <em>What matters.</em></h1>
        <p className="sub">Alfia&apos;s market intelligence system. No predictions or buy/sell recommendations, just what you need to build your own judgment across three horizons.</p>
        {data.story && (
          <button type="button" className="playbtn" onClick={() => setStory(true)}>▶ Story</button>
        )}
      </div>

      {data.story && (
        <button type="button" className="cover" onClick={() => setStory(true)} aria-label="Play this week's story">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/covers/story.jpg" alt="" />
          <span className="txt">
            <span className="dot">▶</span>
            <span>
              <b>The week in one story</b>
              <span>Weekly Review · week of {fmtDate(data.story.start, false)} · under a minute</span>
            </span>
          </span>
        </button>
      )}

      {history.length > 1 && date && (
        <div className="time">
          <div className="row">
            <span>Go back in time · <b className="num">{fmtDate(date)}</b></span>
            {back > 0 && <button type="button" className="link" onClick={() => setBack(0)}>Back to latest</button>}
          </div>
          <input type="range" aria-label="Choose a past date" min={0} max={history.length - 1} value={history.length - 1 - back} onChange={(e) => setBack(history.length - 1 - Number(e.target.value))} />
          <p className="fine">Moves the risk indicator, the indices and the heatmap. Everything else shows the latest.</p>
        </div>
      )}

      <section id="overview" className="anchor">
        {risk && score !== undefined && (
          <div className="two">
            <div className="panel glow warm">
              <h4>Risk &amp; volatility <small>Experimental</small></h4>
              <Gauge value={score} colors={RISK_LEVELS.map((l) => l[2])} label={`Risk ${Math.round(score)} out of 100`} />
              <div className="center" style={{ color: riskLevel(score)[2] }}>
                <span className="huge">{Math.round(score)}</span>
                <b>
                  {riskLevel(score)[1]}
                  {previous !== undefined && ` · ${score >= previous ? "▲ +" : "▼ −"}${Math.abs(Math.round(score - previous))} vs. day before`}
                </b>
              </div>
              <Lines dates={history.map((h) => h.date)} series={[{ name: "Risk", color: "#f97316", v: history.map((h) => h.score) }]} format={(v) => String(Math.round(v))} height={110} mark={at} label="Risk indicator, last 90 days" />
              <p className="fine">Last 90 days. Informational, experimental indicator. It is not a prediction or a recommendation, and its predictive power has not been validated yet.</p>
            </div>
            <div className="panel">
              <h4>Why {risk.score} <small>latest close</small></h4>
              {risk.components.map((c) => (
                <div className="comp" key={c.key}>
                  <span>{c.title}</span>
                  <b>{c.score}</b>
                  <span className="meter"><i style={{ width: `${c.score}%`, background: riskLevel(c.score)[2] }} /></span>
                  <span className="sub">{c.detail} · weight {Math.round(c.weight * 100)}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="two">
          {sentiment && (
            <div className="panel glow red">
              <h4>Market sentiment</h4>
              <Gauge value={sentiment.score} colors={["#dc2626", "#f97316", "#eab308", "#84cc16", "#16a34a"]} label={`Sentiment ${sentiment.score}: ${sentiment.label}`} />
              <div className={`center ${sentiment.score < 45 ? "down" : sentiment.score > 55 ? "up" : "gold"}`}>
                <span className="huge">{sentiment.score}</span>
                <b>{sentiment.label}</b>
              </div>
              <p className="fine">{sentiment.summary} 0 is extreme fear, 100 extreme greed.</p>
            </div>
          )}
          <div className="panel">
            {regime && (
              <>
                <h4>Market regime <small>{fmtDate(regime.date)}</small></h4>
                <div className="arrows">
                  {regime.arrows.map((a) => (
                    <details className="arrow" key={a.name}>
                      <summary>
                        <i className={a.symbol === "↑" ? "gold" : a.symbol === "↓" ? "down" : "muted"}>{a.symbol}</i>
                        <span>{a.name}</span>
                      </summary>
                      <p>{a.note}</p>
                    </details>
                  ))}
                </div>
                <p className="fine">Tap an arrow to see why.</p>
              </>
            )}
            <h4 className="spaced">Market summary</h4>
            <div className="prose"><Paragraphs list={summary} /></div>
            <Link className="link" href="/reporte">View full report →</Link>
          </div>
        </div>
      </section>

      {indices.length > 0 && (
        <section id="indices" className="anchor">
          <h2>Market snapshot · tap a tile</h2>
          <div className="tiles">
            {indices.map((a) => {
              const d = change(a.c, 1);
              return (
                <button type="button" className="idx" key={a.s} onClick={() => setOpen(a.s)}>
                  <small>{a.s}</small>
                  <b>{level(a.s, a.c[now])}</b>
                  <span className={`num ${d >= 0 ? "up" : "down"}`}>{d >= 0 ? "▲" : "▼"} {Math.abs(d).toFixed(2)}%</span>
                  <Area values={a.c.slice(Math.max(0, now - 63), now + 1)} />
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section id="what-mattered" className="anchor">
        <h2>What mattered today</h2>
        <div className="two">
          {funds.length > 0 && (
            <div className="panel">
              <h4>{monthName}, fund by fund</h4>
              <Columns rows={funds} />
              <p className="fine">Change in {monthName}: S&amp;P 500 (SPY), Nasdaq-100 (QQQ), Dow (DIA), small caps (IWM).</p>
            </div>
          )}
          {regime && (
            <div className="panel prose">
              <h4>The daily note <small>{fmtDate(regime.date)}</small></h4>
              <Paragraphs list={regime.mattered.slice(0, 1)} />
              {regime.mattered.length > 1 && (
                <details>
                  <summary>Read the full note</summary>
                  <Paragraphs list={regime.mattered.slice(1)} />
                </details>
              )}
            </div>
          )}
        </div>
        {featured && (
          <div className="panel prose gap">
            <h4>In detail: {featured.symbol} <small>Last 6 months</small></h4>
            {focus && <Area values={focus.c.slice(-126)} height={90} />}
            <Paragraphs list={featured.detail} />
            {focus && <button type="button" className="link" onClick={() => setOpen(focus.s)}>Open the {focus.s} chart</button>}
          </div>
        )}
        {regime && (
          <>
            <h2>The three horizons</h2>
            <div className="horizons">
              {regime.horizons.map((h, i) => (
                <div className="hz" key={h.name}>
                  <div className={`top t${i}`}>
                    <svg viewBox="0 0 44 44" fill="none" strokeWidth="3" strokeLinecap="round" aria-hidden="true">{ICONS[i]}</svg>
                    <div>
                      <b>{h.name}</b>
                      <div className="span">{h.span}</div>
                    </div>
                  </div>
                  <p>{h.text || "Coming soon."}</p>
                  <Link className="link" href={h.href}>View full {h.name} →</Link>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {assets.length > 0 && (
        <section id="heatmap" className="anchor">
          <div className="bar2">
            <h2>Heatmap · tap an asset</h2>
            <div className="seg" role="group" aria-label="Period">
              {PERIODS.map((p) => (
                <button type="button" key={p[0]} aria-pressed={period[0] === p[0]} onClick={() => setPeriod(p)}>{p[0]}</button>
              ))}
            </div>
          </div>
          {(["Stocks", "ETFs", "Crypto"] as const).map((group) => (
            <div key={group}>
              <div className="group">{group}</div>
              <div className="heat">
                {assets.filter((a) => a.g === group).map((a) => {
                  const v = change(a.c, period[1]);
                  return (
                    <button type="button" className="tile" key={a.s} style={{ background: tone(v, period[2]) }} aria-label={`${a.n} ${pct(v)}`} onClick={() => setOpen(a.s)}>
                      <b>{a.s}</b>
                      <span className="num">{pct(v)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      <section id="chart-smart" className="anchor">
        <h2>Chart Smart</h2>
        <div className="panel">
          <p className="sub intro">Patterns found in intraday candles, each explained and compared with entering at random.</p>
          <LazySmart symbols={symbols} />
        </div>
      </section>

      {pulse.length > 0 && (
        <section id="pulse" className="anchor">
          <div className="bar2">
            <h2>Market Pulse</h2>
            <Link className="link" href="/notas">All notes →</Link>
          </div>
          <div className="strip">
            {pulse.map((n) => (
              <Link className="note" href={n.href} key={n.kind}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={n.img} alt="" loading="lazy" />
                <div>
                  <span className="k">{n.kind}</span>
                  <small>{n.when}</small>
                  {n.title && <p>{n.title}</p>}
                  <small>{n.date} · Next: {n.next}</small>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {days.length > 0 && (
        <section id="calendar" className="anchor">
          <h2>On the calendar · week of {fmtDate(days[0], false)}</h2>
          <div className="week">
            {days.map((d) => {
              const list = calendar.filter((e) => e.date === d);
              const when = new Date(`${d}T12:00:00Z`);
              return (
                <div className={`day ${list.some((e) => /jobs report|employment situation|rate decision/i.test(e.text)) ? "hot" : ""}`} key={d}>
                  <small>{when.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}</small>
                  <b>{when.getUTCDate()}</b>
                  {list.map((e, i) => (
                    <div className="ev" key={i} style={{ borderLeftColor: CALENDAR_COLOR[e.kind] }}>
                      {e.text}
                      {e.time && <small>{e.time}</small>}
                      {e.href && <Link className="link" href={e.href}>Follow-up →</Link>}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {news.length > 0 && (
        <section id="news" className="anchor">
          <h2>News with sentiment</h2>
          <div className="newsgrid">
            {news.slice(0, shown).map((n) => (
              <a href={n.h} target="_blank" rel="noopener noreferrer" key={n.h}>
                <i>{n.src[0]}</i>
                <span>
                  <b>{n.t}</b>
                  <small>{n.src} · {n.ago} · <span className={`chip ${n.m === "Positive" ? "up" : n.m === "Negative" ? "down" : ""}`}>{n.m}</span></small>
                </span>
              </a>
            ))}
          </div>
          {shown < news.length && (
            <button type="button" className="link gap" onClick={() => setShown((s) => s + 12)}>Show more headlines ({news.length - shown} left)</button>
          )}
        </section>
      )}

      <section className="anchor">
        <h2>More in Alfia</h2>
        <div className="portals">
          {[
            ["/research", "/covers/quantum.jpg", "Quantum Research", "Alfia's autonomous quant researcher"],
            ["/aprende", "/covers/learn.jpg", "Learn", "One short lesson every weekday"],
          ].map(([href, img, title, text]) => (
            <Link className="portal" href={href} key={href}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt="" loading="lazy" />
              <div>
                <b>{title}</b>
                <span className="sub">{text}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section id="vote" className="anchor">
        <h2>Bullish or bearish for tomorrow?</h2>
        <Poll />
      </section>

      <p className="legal">Educational content, not a recommendation or regulated financial advice. Price data: Yahoo Finance (may be delayed).</p>

      {open && <AssetSheet data={data} symbol={open} now={now} onClose={closeSheet} />}
      {story && <Story data={data} cover={pulse.find((p) => p.kind === "Weekly Review")?.img ?? "/covers/story.jpg"} onClose={closeStory} />}
    </div>
  );
}
