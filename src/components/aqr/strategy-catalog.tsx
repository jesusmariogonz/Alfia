"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { dsrOf, dsrText, dsrWasOverstated, STATUS_LABEL, universeLabel, type Research, type Status } from "@/lib/aqr/ui/model";
import { date, num, pct, signed } from "@/lib/aqr/ui/format";
import { GLOSSARY, type TermKey } from "@/lib/aqr/ui/glossary";
import { Pager, selectClass } from "./lab-explorer";
import { detailHref, EmptyState, ResearchCard, StatusBadge } from "./ui";
import { Info } from "./info";

const PAGE = 24;
const MAX_COMPARE = 3;

type Column = { key: string; label: string; term?: TermKey; value: (r: Research) => number | null | undefined; format: (v: number | null | undefined, r: Research) => string };

const COLUMNS: Column[] = [
  { key: "sharpe", label: "Sharpe", term: "sharpe", value: (r) => r.metrics?.sharpe_sin_ajustar, format: (v) => num(v) },
  { key: "dsr", label: "Deflated", term: "dsr", value: (r) => dsrOf(r.metrics), format: (_, r) => dsrText(r.metrics) },
  { key: "excess", label: "vs B&H", term: "excessSharpe", value: (r) => r.metrics?.referencia?.exceso_sharpe, format: (v) => signed(v) },
  { key: "cagr", label: "CAGR", term: "cagr", value: (r) => r.metrics?.cagr, format: (v) => pct(v) },
  { key: "vol", label: "Vol", term: "vol", value: (r) => r.metrics?.vol_anualizada, format: (v) => pct(v) },
  { key: "dd", label: "Max DD", term: "maxDrawdown", value: (r) => r.metrics?.max_drawdown, format: (v) => pct(v) },
];

export function StrategyCatalog({ items }: { items: Research[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [family, setFamily] = useState("all");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "dsr", dir: -1 });
  const [view, setView] = useState<"table" | "cards">("table");
  const [picked, setPicked] = useState<string[]>([]);
  const [page, setPage] = useState(1);

  const families = useMemo(() => [...new Set(items.map((i) => i.family))].sort(), [items]);
  const statuses = useMemo(() => [...new Set(items.map((i) => i.status))], [items]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const column = COLUMNS.find((c) => c.key === sort.key);
    const value = (r: Research) => column?.value(r) ?? Infinity * sort.dir; // missing values always last
    return items
      .filter((r) => (status === "all" || r.status === status) && (family === "all" || r.family === family))
      .filter((r) => !q || `${r.code} ${r.name} ${r.description} ${r.universe.join(" ")}`.toLowerCase().includes(q))
      .sort((a, b) => (value(a) - value(b)) * sort.dir || a.code.localeCompare(b.code));
  }, [items, query, status, family, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * PAGE, current * PAGE);
  const toggle = (code: string) =>
    setPicked((p) => (p.includes(code) ? p.filter((c) => c !== code) : p.length < MAX_COMPARE ? [...p, code] : p));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Search strategies"
          placeholder="Search strategies or assets"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          className="min-h-9 min-w-0 flex-1 basis-full sm:basis-auto rounded-lg border border-border bg-surface px-3 text-sm text-text placeholder:text-text-muted focus:border-primary sm:max-w-xs"
        />
        <select aria-label="Validation state" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={selectClass}>
          <option value="all">Any state</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s as Status]}
            </option>
          ))}
        </select>
        <select aria-label="Family" value={family} onChange={(e) => { setFamily(e.target.value); setPage(1); }} className={selectClass}>
          <option value="all">All families</option>
          {families.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select
          aria-label="Sort by"
          value={`${sort.key}:${sort.dir}`}
          onChange={(e) => {
            const [key, dir] = e.target.value.split(":");
            setSort({ key, dir: Number(dir) as 1 | -1 });
          }}
          className={selectClass}
        >
          {COLUMNS.flatMap((c) => [
            <option key={`${c.key}-d`} value={`${c.key}:-1`}>
              {c.label}: high to low
            </option>,
            <option key={`${c.key}-a`} value={`${c.key}:1`}>
              {c.label}: low to high
            </option>,
          ])}
        </select>
        <div role="group" aria-label="View" className="ml-auto flex rounded-lg border border-border p-0.5">
          {(["table", "cards"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-8 rounded-md px-3 text-xs capitalize ${view === v ? "bg-primary/20 text-text" : "text-text-muted"}`}>
              {v}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No strategy matches these filters" />
      ) : view === "cards" ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((r) => (
            <ResearchCard key={r.code} r={r} />
          ))}
        </div>
      ) : (
        <>
          {/* Phones get one compact block per strategy instead of a wide table. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {shown.map((r) => (
              <li key={r.code} className="panel p-3">
                <div className="flex items-center gap-2">
                  <input type="checkbox" aria-label={`Compare ${r.code}`} checked={picked.includes(r.code)} disabled={!r.hasSeries || (!picked.includes(r.code) && picked.length >= MAX_COMPARE)} onChange={() => toggle(r.code)} className="h-4 w-4 accent-[var(--primary)]" />
                  <span className="font-data text-xs text-text-muted">{r.code}</span>
                  <span className="ml-auto">
                    <StatusBadge status={r.status} profile={r.passedProfile} />
                  </span>
                </div>
                {r.status === "validated" && dsrWasOverstated(r.metrics) && <p className="mt-1 text-[11px] text-gold">Would not pass today</p>}
                <Link href={detailHref(r.code)} className="mt-2 block">
                  <span className="line-clamp-2 text-sm text-text">{r.name}</span>
                  <span className="mt-2 grid grid-cols-3 gap-2 font-data text-xs">
                    {COLUMNS.map((c) => (
                      <span key={c.key}>
                        <span className="block font-body text-[10px] text-text-muted">{c.label}</span>
                        <span className="text-text">{c.format(c.value(r), r)}</span>
                      </span>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="panel hidden overflow-x-auto md:block">
            <table className="w-full text-right text-xs">
              <thead className="text-text-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">
                    <span className="sr-only">Compare</span>
                  </th>
                  <th className="px-2 py-2 text-left font-medium">Strategy</th>
                  <th className="px-2 py-2 text-left font-medium">State</th>
                  {COLUMNS.map((c) => (
                    <th key={c.key} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className="whitespace-nowrap px-2 py-2 font-medium">
                      <button type="button" className="hover:text-text" onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? ((s.dir * -1) as 1 | -1) : -1 }))}>
                        {c.label}
                        {sort.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                      </button>{" "}
                      {c.term && <Info term={c.term} label={GLOSSARY[c.term].label} />}
                    </th>
                  ))}
                  <th className="px-3 py-2 font-medium">Tested</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.code} className="border-t border-border hover:bg-primary/5">
                    <td className="px-3 py-2 text-left">
                      <input type="checkbox" aria-label={`Compare ${r.code}`} title={r.hasSeries ? "Add to comparison" : "No daily series to compare"} checked={picked.includes(r.code)} disabled={!r.hasSeries || (!picked.includes(r.code) && picked.length >= MAX_COMPARE)} onChange={() => toggle(r.code)} className="h-4 w-4 accent-[var(--primary)]" />
                    </td>
                    <td className="max-w-sm px-2 py-2 text-left">
                      <Link href={detailHref(r.code)} className="block hover:text-green-bright">
                        <span className="font-data text-text-muted">{r.code}</span>
                        <span className="block truncate text-text">{r.name}</span>
                        <span className="block truncate text-[11px] text-text-muted">
                          {r.family} · {universeLabel(r)}
                        </span>
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-left">
                      <StatusBadge status={r.status} profile={r.passedProfile} />
                      {r.status === "validated" && dsrWasOverstated(r.metrics) && <span className="mt-1 block text-[11px] text-gold">Would not pass today</span>}
                    </td>
                    {COLUMNS.map((c) => (
                      <td key={c.key} className="whitespace-nowrap px-2 py-2 font-data text-text">
                        {c.format(c.value(r), r)}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-3 py-2 text-text-muted">{date(r.resultDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {pages > 1 && <Pager page={current} pages={pages} onPage={setPage} />}

      {picked.length > 0 && (
        <div className="sticky bottom-20 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary bg-surface-2 px-4 py-3 shadow-2xl md:bottom-4">
          <span className="text-xs text-text">
            Selected: <span className="font-data">{picked.join(", ")}</span>
            <span className="text-text-muted"> (up to {MAX_COMPARE})</span>
          </span>
          <span className="flex gap-2">
            <button type="button" onClick={() => setPicked([])} className="min-h-9 rounded-lg border border-border px-3 text-xs text-text">
              Clear
            </button>
            <button type="button" onClick={() => router.push(`/research/performance?s=${picked.join(",")}`)} className="min-h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-bg">
              {picked.length > 1 ? "Compare strategies" : "See performance"}
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
