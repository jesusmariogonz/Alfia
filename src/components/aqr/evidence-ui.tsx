/* Blocks shared by the discovery, map, validation and vault pages. */

import Link from "next/link";
import { detailHref, StatusBadge } from "@/components/aqr/ui";
import { DIRECTION_NAME, type Item } from "@/lib/aqr/ui/evidence";
import { TIERS } from "@/lib/aqr/ui/tiers";
import { dsrText, universeLabel } from "@/lib/aqr/ui/model";
import { num, pct } from "@/lib/aqr/ui/format";

export function TierBadge({ tier }: { tier: number }) {
  const t = TIERS.find((x) => x.tier === tier);
  if (!t) return null;
  return (
    <span title={t.rule} className={`rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${tier >= 2 ? "border-data-up/50 text-data-up" : "border-gold/50 text-gold"}`}>
      {t.label}
    </span>
  );
}

export function FunnelBars({ steps }: { steps: { label: string; n: number }[] }) {
  const top = Math.max(steps[0]?.n ?? 1, 1);
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((s) => (
        <li key={s.label}>
          <span className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-text-muted">{s.label}</span>
            <span className="font-data font-semibold text-text">{s.n}</span>
          </span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-border">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(s.n / top) * 100}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Candidate({ item }: { item: Item }) {
  const m = item.metrics;
  return (
    <Link href={detailHref(item.code)} className="panel block min-w-0 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-data text-xs text-text-muted">{item.code}</span>
        <TierBadge tier={item.tier} />
        <StatusBadge status={item.status} />
      </div>
      <p className="mt-2 line-clamp-2 font-display text-sm font-semibold text-text">{item.name}</p>
      <p className="mt-1 truncate text-xs text-text-muted">
        {DIRECTION_NAME[item.direction]} · {universeLabel(item, 4)}
      </p>
      {m && (
        <p className="mt-2 font-data text-xs text-text">
          DSR {dsrText(m)} · Sharpe {num(m.sharpe_sin_ajustar)} · CAGR {pct(m.cagr)} · Max DD {pct(m.max_drawdown)}
        </p>
      )}
    </Link>
  );
}

const STATE_TONE: Record<string, string> = {
  Unexplored: "text-primary",
  "Barely explored": "text-primary",
  Open: "text-data-up",
  "Well explored": "text-text-muted",
  "Saturation risk": "text-gold",
};

export function DirectionState({ state, data }: { state: string; data: string }) {
  return (
    <span className="flex flex-wrap gap-x-2 text-xs">
      <span className={`font-semibold ${STATE_TONE[state] ?? "text-text"}`}>{state}</span>
      <span className="text-text-muted">{data === "partial" ? "Data only partly available" : "Data available"}</span>
    </span>
  );
}

export function Allocation({ plan }: { plan: { muestra: number; falta: string; partes: { id: string; nombre: string; objetivo: number; real: number; n: number }[] } }) {
  return (
    <div>
      <ul className="flex flex-col gap-3">
        {plan.partes.map((p) => (
          <li key={p.id}>
            <span className="flex items-baseline justify-between gap-2 text-sm">
              <span className={p.id === plan.falta ? "font-semibold text-text" : "text-text-muted"}>
                {p.nombre}
                {p.id === plan.falta && <span className="ml-2 text-[11px] text-primary">next</span>}
              </span>
              <span className="font-data text-xs text-text">
                {Math.round(p.real * 100)}% <span className="text-text-muted">of {Math.round(p.objetivo * 100)}% target</span>
              </span>
            </span>
            <span className="relative mt-1 block h-1.5 rounded-full bg-border">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(p.real, 1) * 100}%` }} />
              <span aria-hidden="true" className="absolute top-[-3px] h-3 w-0.5 bg-text" style={{ left: `${p.objetivo * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-text-muted">
        Share of the last {plan.muestra} hypotheses. The targets are a starting proposal for where to spend research, not fitted parameters.
      </p>
    </div>
  );
}
