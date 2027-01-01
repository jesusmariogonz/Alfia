"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { selectClass } from "./lab-explorer";

type Option = { code: string; name: string; status: string };

/** Chooses which backtests to chart. The selection lives in the URL, so a view
 *  can be shared or bookmarked. */
export function StrategyPicker({ options, selected }: { options: Option[]; selected: string[] }) {
  const router = useRouter();
  const [loading, start] = useTransition();
  const show = (codes: string[]) => start(() => router.push(`/research/performance?s=${codes.join(",")}`, { scroll: false }));
  const rest = options.filter((o) => !selected.includes(o.code));

  return (
    <div className="flex flex-wrap items-center gap-2">
      {selected.map((code, i) => (
        <span key={code} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-surface px-2.5 text-xs text-text">
          <span className="h-2 w-3 rounded-sm" style={{ background: `var(--series-${[1, 3, 4][i]})` }} />
          <span className="font-data">{code}</span>
          {selected.length > 1 && (
            <button type="button" aria-label={`Remove ${code}`} onClick={() => show(selected.filter((c) => c !== code))} className="px-1 text-text-muted hover:text-text">
              ×
            </button>
          )}
        </span>
      ))}
      {selected.length < 3 && rest.length > 0 && (
        <select aria-label="Add a strategy to compare" value="" onChange={(e) => show([...selected, e.target.value])} className={`${selectClass} max-w-full sm:max-w-sm`}>
          <option value="" disabled>
            + Compare another strategy
          </option>
          {rest.map((o) => (
            <option key={o.code} value={o.code}>
              {o.code} · {o.status} · {o.name.slice(0, 60)}
            </option>
          ))}
        </select>
      )}
      {selected.length === 1 && rest.length > 0 && (
        <select aria-label="Switch strategy" value="" onChange={(e) => show([e.target.value])} className={`${selectClass} max-w-full sm:max-w-xs`}>
          <option value="" disabled>
            Switch strategy
          </option>
          {rest.map((o) => (
            <option key={o.code} value={o.code}>
              {o.code} · {o.status} · {o.name.slice(0, 60)}
            </option>
          ))}
        </select>
      )}
      <span aria-live="polite" className="text-xs text-text-muted">
        {loading ? "Loading series…" : ""}
      </span>
    </div>
  );
}
