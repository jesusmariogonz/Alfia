/* Shared building blocks of the AQR interface (server-safe). */

import Link from "next/link";
import { STATUS_HELP, STATUS_LABEL, type Flag, type Research, type Stage, type StageState, type Status } from "@/lib/aqr/ui/model";
import { PROFILE_HELP, GLOSSARY, type TermKey } from "@/lib/aqr/ui/glossary";
import { date, num, pct, signed } from "@/lib/aqr/ui/format";
import { dsrText, dsrWasOverstated, universeLabel } from "@/lib/aqr/ui/model";
import { Icon } from "./icons";
import { Info } from "./info";

export function PageHeader({
  title,
  intro,
  eyebrow,
  actions,
}: {
  title: string;
  intro?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-xs text-text-muted">{eyebrow}</p>}
        <h1 className="mt-1 font-display text-2xl font-semibold text-text md:text-3xl">{title}</h1>
        {intro && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-muted">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ children, hint, action }: { children: React.ReactNode; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h2 className="font-display text-base font-semibold text-text">{children}</h2>
        {hint && <p className="mt-0.5 text-xs text-text-muted">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function ActionLink({ href, children, primary }: { href: string; children: React.ReactNode; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={
        primary
          ? "inline-flex min-h-9 items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-bg transition-opacity hover:opacity-90"
          : "inline-flex min-h-9 items-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-text transition-colors hover:border-primary"
      }
    >
      {children}
    </Link>
  );
}

const STATUS_TONE: Record<Status, string> = {
  pending: "border-border text-text-muted",
  running: "border-accent/50 bg-accent/10 text-accent",
  completed: "border-accent/50 bg-accent/10 text-accent",
  validated: "border-data-up/50 bg-data-up/10 text-data-up",
  rejected: "border-data-down/50 bg-data-down/10 text-data-down",
  mixed: "border-gold/50 bg-gold/10 text-gold",
  inconclusive: "border-gold/50 bg-gold/10 text-gold",
  failed: "border-data-down/50 text-data-down",
};

const STATUS_ICON = {
  pending: "dash",
  running: "dash",
  completed: "check",
  validated: "check",
  rejected: "cross",
  mixed: "alert",
  inconclusive: "alert",
  failed: "alert",
} as const;

export function StatusBadge({ status, profile }: { status: Status; profile?: Research["passedProfile"] }) {
  return (
    <span
      title={`${STATUS_HELP[status]}${profile && status === "validated" ? ` ${PROFILE_HELP[profile]}` : ""}`}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[status]}`}
    >
      <Icon name={STATUS_ICON[status]} size={12} className={status === "running" ? "aqr-live" : ""} />
      {STATUS_LABEL[status]}
      {status === "validated" && profile && <span className="font-normal opacity-80">· {profile.toLowerCase()}</span>}
    </span>
  );
}

const STAGE_TONE: Record<StageState, { dot: string; text: string }> = {
  done: { dot: "border-primary bg-primary/20 text-primary", text: "text-text" },
  running: { dot: "border-accent bg-accent/20 text-accent aqr-live", text: "text-accent" },
  pending: { dot: "border-border text-text-muted", text: "text-text-muted" },
  failed: { dot: "border-data-down text-data-down", text: "text-data-down" },
  validated: { dot: "border-data-up bg-data-up/20 text-data-up", text: "text-data-up" },
  rejected: { dot: "border-data-down bg-data-down/20 text-data-down", text: "text-data-down" },
  mixed: { dot: "border-gold bg-gold/20 text-gold", text: "text-gold" },
};

const STAGE_ICON: Record<StageState, "check" | "cross" | "dash" | "alert"> = {
  done: "check",
  running: "dash",
  pending: "dash",
  failed: "alert",
  validated: "check",
  rejected: "cross",
  mixed: "alert",
};

/** Hypothesis → experiment → backtest → validation → decision. */
export function Pipeline({ stages, compact }: { stages: Stage[]; compact?: boolean }) {
  if (compact) {
    return (
      <ol className="flex items-center" aria-label={stages.map((s) => `${s.label}: ${s.state}`).join(", ")}>
        {stages.map((s, i) => (
          <li key={s.key} className={`flex items-center ${i ? "flex-1" : ""}`} title={`${s.label}: ${s.detail}`}>
            {i > 0 && <span className={`h-px flex-1 ${s.state === "pending" ? "bg-border" : "bg-primary/50"}`} />}
            <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${STAGE_TONE[s.state].dot}`}>
              <Icon name={STAGE_ICON[s.state]} size={11} />
            </span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ol className="flex flex-col gap-0 md:flex-row">
      {stages.map((s, i) => (
        <li key={s.key} className="relative flex flex-1 gap-3 pb-4 last:pb-0 md:flex-col md:items-center md:pb-0 md:text-center">
          {i < stages.length - 1 && (
            <>
              <span aria-hidden className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px bg-border md:hidden" />
              <span
                aria-hidden
                className={`absolute left-[calc(50%+1.25rem)] top-4 hidden h-px w-[calc(100%-2.5rem)] md:block ${stages[i + 1].state === "pending" ? "bg-border" : "bg-primary/50"}`}
              />
            </>
          )}
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${STAGE_TONE[s.state].dot}`}>
            <Icon name={STAGE_ICON[s.state]} size={15} />
          </span>
          <span className="md:px-2">
            <span className={`block text-xs font-semibold uppercase tracking-wide ${STAGE_TONE[s.state].text}`}>{s.label}</span>
            <span className="mt-0.5 block text-xs leading-snug text-text-muted">{s.detail}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Kpi({
  label,
  term,
  value,
  context,
  reading,
  tone,
  href,
}: {
  label?: string;
  term?: TermKey;
  value: React.ReactNode;
  context?: React.ReactNode;
  /** Plain-language interpretation of this value. */
  reading?: React.ReactNode;
  tone?: "up" | "down" | "warn";
  href?: string;
}) {
  const color = tone === "up" ? "text-data-up" : tone === "down" ? "text-data-down" : tone === "warn" ? "text-gold" : "text-text";
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-xs text-text-muted">
        {label ?? (term ? GLOSSARY[term].label : "")}
        {term && <Info term={term} />}
      </span>
      <span className={`mt-1 block font-data text-2xl font-semibold ${color}`}>{value}</span>
      {context && <span className="mt-1 block text-xs text-text-muted">{context}</span>}
      {reading && <span className="mt-2 block border-t border-border pt-2 text-xs leading-snug text-text">{reading}</span>}
    </>
  );
  return href ? (
    <Link href={href} className="panel block min-w-0 p-4">
      {body}
    </Link>
  ) : (
    <div className="panel min-w-0 p-4">{body}</div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border px-5 py-8 text-center">
      <p className="font-display text-sm font-semibold text-text">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-text-muted">{children}</div>}
    </div>
  );
}

export function ErrorState({ what = "the laboratory" }: { what?: string }) {
  return (
    <div role="alert" className="panel border-data-down/40 p-6">
      <p className="font-display text-sm font-semibold text-data-down">Could not load {what}</p>
      <p className="mt-1.5 text-sm text-text-muted">
        The research database did not answer. Nothing was changed; reload the page in a moment.
      </p>
    </div>
  );
}

export function SimulatedTag() {
  return (
    <span
      title="Historical simulation of the rules, after modelled costs. Not real trading."
      className="inline-flex items-center gap-1 rounded-full border border-accent/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent"
    >
      Backtest · simulated
    </span>
  );
}

export function Flags({ flags }: { flags: Flag[] }) {
  if (!flags.length) return null;
  return (
    <ul className="flex flex-col gap-2">
      {flags.map((f) => (
        <li key={f.key} className="flex gap-2 rounded-lg border border-gold/30 bg-gold/5 p-3 text-xs">
          <Icon name="alert" size={14} className="mt-0.5 shrink-0 text-gold" />
          <span>
            <span className="font-semibold text-gold">{f.label}.</span> <span className="text-text-muted">{f.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export const detailHref = (code: string) => `/research/lab/${encodeURIComponent(code)}`;

/** Card for one line of research, used wherever experiments are listed. */
export function ResearchCard({ r }: { r: Research }) {
  const m = r.metrics;
  const excess = m?.referencia?.exceso_sharpe;
  return (
    <Link href={detailHref(r.code)} className="panel aqr-enter flex min-w-0 flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-data text-xs text-text-muted">
          {r.code}
          {r.experiments > 1 && ` · ${r.experiments} experiments`}
        </span>
        <StatusBadge status={r.status} profile={r.passedProfile} />
      </div>
      <div className="min-w-0">
        <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-text">{r.name}</h3>
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-text-muted">{r.description}</p>
      </div>
      <div className="flex flex-wrap gap-1.5 text-[11px] text-text-muted">
        <span className="rounded-md border border-border px-1.5 py-0.5">{r.family}</span>
        <span className="max-w-full truncate rounded-md border border-border px-1.5 py-0.5">{universeLabel(r)}</span>
      </div>
      {r.status === "validated" && dsrWasOverstated(m) && (
        <p className="text-[11px] text-gold">Would not pass today: corrected deflated Sharpe {dsrText(m)}.</p>
      )}
      <div className="mt-auto">
        {m ? (
          <dl className="grid grid-cols-4 gap-2 border-t border-border pt-3 font-data text-xs">
            <Mini k="Sharpe" v={num(m.sharpe_sin_ajustar)} />
            <Mini k="vs B&H" v={signed(excess)} tone={typeof excess === "number" ? (excess > 0 ? "up" : "down") : undefined} />
            <Mini k="CAGR" v={pct(m.cagr)} />
            <Mini k="Max DD" v={pct(m.max_drawdown)} />
          </dl>
        ) : (
          <p className="border-t border-border pt-3 text-xs text-text-muted">
            {r.simulatedOnly ? "Only a simulated pipeline test, no real result." : "No backtest result yet."}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Pipeline stages={r.stages} compact />
        </div>
        <span className="shrink-0 text-[11px] text-text-muted">{date(r.resultDate ?? r.createdAt)}</span>
      </div>
    </Link>
  );
}

function Mini({ k, v, tone }: { k: string; v: string; tone?: "up" | "down" }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-wide text-text-muted">{k}</dt>
      <dd className={tone === "up" ? "text-data-up" : tone === "down" ? "text-data-down" : "text-text"}>{v}</dd>
    </div>
  );
}
