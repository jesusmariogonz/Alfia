"use client";

import { useMemo, useState } from "react";
import type { Research, Status } from "@/lib/aqr/ui/model";
import { STATUS_LABEL, dsrOf } from "@/lib/aqr/ui/model";
import { EmptyState, ResearchCard } from "./ui";

const PAGE = 12;
const STATUS_ORDER: Status[] = ["validated", "mixed", "rejected", "inconclusive", "running", "completed", "pending", "failed"];

const SORTS = {
  recent: { label: "Latest activity", value: (r: Research) => Date.parse(r.resultDate ?? r.createdAt) },
  sharpe: { label: "Sharpe", value: (r: Research) => r.metrics?.sharpe_sin_ajustar ?? -Infinity },
  excess: { label: "Excess over benchmark", value: (r: Research) => r.metrics?.referencia?.exceso_sharpe ?? -Infinity },
  dsr: { label: "Deflated Sharpe", value: (r: Research) => dsrOf(r.metrics) ?? -Infinity },
  created: { label: "Newest hypothesis", value: (r: Research) => Date.parse(r.createdAt) },
} as const;

export const selectClass = "min-h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-text focus:border-primary";

export function LabExplorer({ items, initialStatus, initialQuery }: { items: Research[]; initialStatus: string; initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState(STATUS_ORDER.includes(initialStatus as Status) ? initialStatus : "all");
  const [family, setFamily] = useState("all");
  const [sort, setSort] = useState<keyof typeof SORTS>("recent");
  const [page, setPage] = useState(1);

  const families = useMemo(() => [...new Set(items.map((i) => i.family))].sort(), [items]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((r) => (status === "all" || r.status === status) && (family === "all" || r.family === family))
      .filter((r) => !q || `${r.code} ${r.name} ${r.description} ${r.universe.join(" ")}`.toLowerCase().includes(q))
      .sort((a, b) => SORTS[sort].value(b) - SORTS[sort].value(a));
  }, [items, query, status, family, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, pages);
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const clear = () => {
    setQuery("");
    setStatus("all");
    setFamily("all");
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status">
        {["all", ...STATUS_ORDER].map((s) => {
          const count = s === "all" ? items.length : items.filter((r) => r.status === s).length;
          if (!count && s !== "all" && s !== status) return null;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => reset(setStatus)(s)}
              className={`min-h-8 rounded-full border px-3 text-xs font-medium ${status === s ? "border-primary bg-primary/20 text-text" : "border-border text-text-muted hover:text-text"}`}
            >
              {s === "all" ? "All" : STATUS_LABEL[s as Status]} <span className="font-data opacity-70">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Filter research"
          placeholder="Filter by name, code or asset"
          value={query}
          onChange={(e) => reset(setQuery)(e.target.value)}
          className="min-h-9 min-w-0 flex-1 basis-full sm:basis-auto rounded-lg border border-border bg-surface px-3 text-sm text-text placeholder:text-text-muted focus:border-primary sm:max-w-xs"
        />
        <select aria-label="Research family" value={family} onChange={(e) => reset(setFamily)(e.target.value)} className={selectClass}>
          <option value="all">All families</option>
          {families.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select aria-label="Sort by" value={sort} onChange={(e) => reset(setSort)(e.target.value as keyof typeof SORTS)} className={selectClass}>
          {Object.entries(SORTS).map(([k, s]) => (
            <option key={k} value={k}>
              Sort: {s.label}
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-text-muted" aria-live="polite">
          {filtered.length} of {items.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Nothing matches these filters">
          <button type="button" onClick={clear} className="text-green-bright underline">
            Clear filters
          </button>
        </EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.slice((current - 1) * PAGE, current * PAGE).map((r) => (
            <ResearchCard key={r.code} r={r} />
          ))}
        </div>
      )}

      {pages > 1 && <Pager page={current} pages={pages} onPage={setPage} />}
    </div>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  const button = "min-h-9 rounded-lg border border-border px-3 text-xs text-text hover:border-primary disabled:opacity-40 disabled:hover:border-border";
  const go = (p: number) => {
    onPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-3">
      <button type="button" className={button} disabled={page <= 1} onClick={() => go(page - 1)}>
        Previous
      </button>
      <span className="text-xs text-text-muted">
        Page {page} of {pages}
      </span>
      <button type="button" className={button} disabled={page >= pages} onClick={() => go(page + 1)}>
        Next
      </button>
    </nav>
  );
}
