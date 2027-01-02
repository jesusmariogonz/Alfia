import Link from "next/link";
import { enDeep } from "@/lib/i18n/aqr-en";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/aqr/owner";
import { obtenerDetalleUI } from "@/lib/aqr/db";
import { getLab, isPublicNote, type Lab } from "@/lib/aqr/ui/data";
import { getSeries } from "@/lib/aqr/ui/series";
import { criteriaOf, FAILURE_LABEL, STATUS_HELP, type Metrics, type PolicyRow, type Research, dsrText, dsrWasOverstated } from "@/lib/aqr/ui/model";
import { PROFILE_HELP } from "@/lib/aqr/ui/glossary";
import { date, dateTime, num, pct, signed } from "@/lib/aqr/ui/format";
import {
  detailHref,
  EmptyState,
  ErrorState,
  Flags,
  PageHeader,
  Pipeline,
  SectionTitle,
  SimulatedTag,
  StatusBadge,
} from "@/components/aqr/ui";
import { Icon } from "@/components/aqr/icons";
import { Info } from "@/components/aqr/info";
import { MetricGrid } from "@/components/aqr/metric-grid";
import { BacktestExplorer } from "@/components/aqr/charts/backtest-explorer";
import { Columns } from "@/components/aqr/charts/bars";

type Detail = {
  codigos: { id: number; codigo_senal: string | null; codigo_comparacion: string | null; desarrollo_ok: boolean | null; desarrollo_error: string | null; dataset_hash: string | null }[];
  intentos: { id: number; tipo_falla: string | null; detalle: string | null; created_at: Date; resuelto_at: Date | null }[];
  notas: { id: number; tipo: string; contenido: string; created_at: Date }[];
  trabajos: { id: number; tipo: string; proveedor: string; estado: string; costo_usd: string | number | null; error: string | null; created_at: Date }[];
  confirmaciones: { id: number; periodo_desde: string; periodo_hasta: string; veredicto: string; error: string | null }[];
  fuente: { titulo: string; url: string | null } | null;
};

export default async function ResearchDetailPage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code);
  const lab = await getLab();
  if (!lab) return <ErrorState />;
  const r = lab.research.find((x) => x.code === code || String(x.id) === code);
  if (!r) notFound();
  const h = lab.hypotheses.find((x) => x.id === r.id)!;

  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    detail,
    seriesMap,
  ] = await Promise.all([
    supabase.auth.getUser(),
    (obtenerDetalleUI(r.id, h.source_id) as Promise<Detail>).catch((err) => {
      console.error("AQR: detail", r.code, err);
      return null;
    }).then(enDeep),
    r.resultId && r.hasSeries ? getSeries([r.resultId]) : Promise.resolve(new Map()),
  ]);
  const series = r.resultId ? seriesMap.get(r.resultId) : undefined;
  const owner = isOwner(user?.email);
  const evaluations = lab.evaluations
    .filter((e) => e.backtest_result_id === r.resultId)
    .filter((e, i, all) => all.findIndex((x) => x.perfil === e.perfil) === i);
  const m = r.metrics;
  const parent = lab.research.find((x) => x.id === r.parentId);
  const children = lab.research.filter((x) => x.parentId === r.id);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/research/lab" className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text">
          <Icon name="back" size={13} /> Experiments
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="font-data text-sm text-text-muted">{r.code}</span>
          <StatusBadge status={r.status} profile={r.passedProfile} />
          <span className="rounded-md border border-border px-1.5 py-0.5 text-[11px] text-text-muted">{r.family}</span>
          {r.version > 1 && <span className="rounded-md border border-border px-1.5 py-0.5 text-[11px] text-text-muted">Version {r.version}</span>}
          {m && <SimulatedTag />}
        </div>
        <div className="mt-2">
          <PageHeader title={r.name} intro={r.description} />
        </div>
      </div>

      <section className="panel p-5">
        <Pipeline stages={r.stages} />
        <p className="mt-4 border-t border-border pt-3 text-xs text-text-muted">{STATUS_HELP[r.status]}</p>
      </section>

      <Why r={r} metrics={m} evaluations={evaluations} />

      {r.flags.length > 0 && (
        <section>
          <SectionTitle hint="Automatic checks on the stored measurements. They do not change the verdict.">Warning signs</SectionTitle>
          <Flags flags={r.flags} />
        </section>
      )}

      {m ? (
        <>
          <section>
            <SectionTitle hint={`Whole tested period, after modelled costs. Backtest of ${date(r.resultDate)}.`}>Key figures</SectionTitle>
            <MetricGrid metrics={m} series={series ?? null} />
          </section>
          <section>
            <SectionTitle hint="Strategy against buying and holding the same assets. Historical simulation.">Performance</SectionTitle>
            {series ? (
              <BacktestExplorer items={[{ code: r.code, color: "var(--series-1)", periodsPerYear: m.periodos_por_anio ?? 252, series }]} />
            ) : (
              <EmptyState title="No daily series for this backtest">
                It ran before the engine started storing daily returns, so there are no curves to draw. The figures above are the recorded ones.
              </EmptyState>
            )}
          </section>
          <Robustness m={m} />
        </>
      ) : (
        <EmptyState title="No backtest result yet">
          {r.simulatedOnly ? "Only a simulated test of the pipeline exists, which says nothing about the idea." : "Figures and charts appear once the engine measures this hypothesis."}
        </EmptyState>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <Fact title="Why it could work" text={h.fundamento} />
        <Fact title="What would count as success" text={h.metrica_exito} />
        <Fact title="Known risks" text={h.riesgos} />
        <div className="panel p-4">
          <h2 className="font-display text-sm font-semibold text-text">Scope</h2>
          <dl className="mt-2 flex flex-col gap-2 text-xs">
            <Row k="Assets">{r.universe.length ? r.universe.join(", ") : h.universo || "—"}</Row>
            <Row k="Horizon">{h.horizonte || "—"}</Row>
            <Row k="Registered">{date(h.created_at)}</Row>
            {detail?.fuente && (
              <Row k="Source">
                {detail.fuente.url ? (
                  <a href={detail.fuente.url} target="_blank" rel="noopener noreferrer" className="text-green-bright hover:underline">
                    {detail.fuente.titulo}
                  </a>
                ) : (
                  detail.fuente.titulo
                )}
              </Row>
            )}
            {parent && (
              <Row k="Continues">
                <Link href={detailHref(parent.code)} className="text-green-bright hover:underline">
                  {parent.code}
                </Link>
                {h.cambio ? ` — ${h.cambio}` : ""}
              </Row>
            )}
            {children.length > 0 && (
              <Row k="Later versions">
                {children.map((c) => (
                  <Link key={c.id} href={detailHref(c.code)} className="mr-2 text-green-bright hover:underline">
                    {c.code}
                  </Link>
                ))}
              </Row>
            )}
          </dl>
        </div>
      </section>

      <Technical lab={lab} r={r} detail={detail} owner={owner} />
    </div>
  );
}

const WHY_TITLE: Partial<Record<Research["status"], string>> = {
  validated: "Why it was validated",
  rejected: "Why it was rejected",
  mixed: "Why the result is mixed",
  inconclusive: "Why it is inconclusive",
  failed: "What failed",
};

function Why({ r, metrics, evaluations }: { r: Research; metrics: Metrics | null; evaluations: PolicyRow[] }) {
  if (!evaluations.length && !r.reason && r.status !== "failed") return null;
  return (
    <section className="panel p-5" id="why">
      <SectionTitle hint="Fixed thresholds set before the test; no language model takes part in the verdict.">
        {WHY_TITLE[r.status] ?? "Latest assessment"}
      </SectionTitle>
      {r.status === "failed" && (
        <p className="text-sm text-text-muted">
          The last attempt stopped for a technical reason (code, data or compute), so there is no result to judge. The engine retries it in a later cycle.
        </p>
      )}
      {metrics &&
        evaluations.map((e) => (
          <div key={e.id} className="mb-4 last:mb-0">
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
              <span className="font-semibold text-text">{e.perfil.charAt(0) + e.perfil.slice(1).toLowerCase()} profile</span>
              <Info text={PROFILE_HELP[e.perfil]} label={`${e.perfil.toLowerCase()} profile`} />
              <span>
                · {e.estado === "PASS" ? "passed" : e.estado === "FAIL" ? "failed" : e.estado === "CONDITIONAL" ? "partly passed" : "not enough data"} ·{" "}
                {date(e.created_at)}
              </span>
            </p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {criteriaOf(metrics, e.parametros).map((c) => (
                <li key={c.label} className="flex gap-2.5 rounded-lg border border-border bg-bg/40 p-3">
                  <Icon
                    name={c.pass === null ? "dash" : c.pass ? "check" : "cross"}
                    size={16}
                    className={`mt-0.5 shrink-0 ${c.pass === null ? "text-text-muted" : c.pass ? "text-data-up" : "text-data-down"}`}
                  />
                  <span className="min-w-0 text-xs">
                    <span className="block font-semibold text-text">
                      {c.label}
                      <span className="sr-only">{c.pass === null ? ": not evaluated here" : c.pass ? ": passed" : ": not met"}</span>
                    </span>
                    <span className="block font-data text-text">{c.value}</span>
                    <span className="block text-text-muted">
                      Needs {c.threshold}
                      {!c.decisive && " (informative only)"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            {e.estado === "PASS" && dsrWasOverstated(metrics, e.parametros.dsr_umbral) && (
              <p className="mt-2 rounded-lg border border-gold/40 bg-gold/10 p-3 text-xs leading-relaxed text-text">
                This verdict used the earlier deflated Sharpe ({metrics.dsr!.toFixed(2)}), which saturated at 1 and overstated the
                evidence. Corrected, it is {dsrText(metrics)}, below the {e.parametros.dsr_umbral} required. Recorded verdicts are not
                rewritten.
              </p>
            )}
          </div>
        ))}
      {r.reason && (
        <details className="mt-3 text-xs text-text-muted">
          <summary className="cursor-pointer hover:text-text">Engine record, as written</summary>
          <p className="mt-2 leading-relaxed">{evaluations[0]?.explicacion ?? r.reason}</p>
          {evaluations[0] && <p className="mt-2 leading-relaxed">{evaluations[0].recomendacion}</p>}
        </details>
      )}
    </section>
  );
}

function Robustness({ m }: { m: Metrics }) {
  const blocks = m.walkforward_bloques ?? [];
  const costs = m.sensibilidad_costos ?? [];
  const same = m.misma_exposicion;
  const ref = m.referencia;
  if (!blocks.length && !costs.length && !same && !ref) return null;
  return (
    <section>
      <SectionTitle hint="Does the result hold across periods, costs and fair comparisons?">Robustness</SectionTitle>
      <div className="grid gap-4 xl:grid-cols-2">
        {blocks.length > 0 && (
          <div className="panel p-4">
            <Columns
              title="Sharpe in each walk-forward block"
              format="number"
              items={blocks.map((b) => ({ label: `#${b.bloque}`, tip: `Block ${b.bloque}, ${b.n_dias} days${b.sharpe === null ? ", not measurable" : ""}`, value: b.sharpe ?? 0 }))}
            />
          </div>
        )}
        {(ref || same) && (
          <div className="panel p-4">
            <h3 className="text-xs font-semibold text-text">Where the return comes from</h3>
            <dl className="mt-3 flex flex-col gap-2 text-xs">
              {ref && (
                <>
                  <Row k={<>Excess Sharpe <Info term="excessSharpe" /></>}>{signed(ref.exceso_sharpe)}</Row>
                  <Row k={<>Beta <Info term="beta" /></>}>{num(ref.beta)}</Row>
                  <Row k={<>Alpha <Info term="alpha" /></>}>{pct(ref.alfa_anualizada)}</Row>
                </>
              )}
              {same && (
                <Row k={<>Vs. same market exposure <Info text="The same assets held only when the strategy is invested and in the same proportion. Separates choosing from merely being in the market." label="same exposure" /></>}>
                  Sharpe {signed(same.exceso_sharpe)} · CAGR {signed(same.exceso_cagr === undefined ? null : same.exceso_cagr * 100, 1)} pts
                </Row>
              )}
            </dl>
          </div>
        )}
        {costs.length > 0 && (
          <div className="panel overflow-x-auto p-4 xl:col-span-2">
            <h3 className="text-xs font-semibold text-text">Sensitivity to trading costs</h3>
            <table className="mt-2 w-full text-right font-data text-xs">
              <thead className="font-body text-text-muted">
                <tr>
                  <th className="py-1.5 text-left font-medium">Cost per trade</th>
                  <th className="px-2 font-medium">Sharpe</th>
                  <th className="px-2 font-medium">CAGR</th>
                  <th className="px-2 font-medium">Volatility</th>
                  <th className="pl-2 font-medium">Max DD</th>
                </tr>
              </thead>
              <tbody>
                {costs.map((c) => (
                  <tr key={c.costo} className="border-t border-border text-text">
                    <td className="py-1.5 text-left">{pct(c.costo, 2)}</td>
                    <td className="px-2">{num(c.sharpe)}</td>
                    <td className="px-2">{pct(c.cagr)}</td>
                    <td className="px-2">{pct(c.vol_anualizada)}</td>
                    <td className="pl-2">{pct(c.max_drawdown)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function Technical({ lab, r, detail, owner }: { lab: Lab; r: Research; detail: Detail | null; owner: boolean }) {
  const experiments = lab.experiments.filter((e) => e.hypothesis_id === r.id);
  const ids = new Set(experiments.map((e) => e.id));
  const runs = lab.results.filter((x) => ids.has(x.experiment_id));
  const notes = (detail?.notas ?? []).filter(isPublicNote);

  return (
    <section>
      <SectionTitle hint="Parameters, code, history and raw measurements.">Technical record</SectionTitle>
      <div className="flex flex-col gap-2">
        <Fold title={`Runs (${runs.length})`}>
          {runs.length === 0 ? (
            <p className="text-text-muted">No runs yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {runs.map((x) => (
                <li key={x.id} className="py-2">
                  <p className="flex flex-wrap gap-2">
                    <span className="text-text">{dateTime(x.created_at)}</span>
                    <span className="text-text-muted">experiment #{x.experiment_id}</span>
                    <span className={x.proveedor === "mock" ? "font-semibold text-gold" : "text-text-muted"}>
                      {x.proveedor === "mock" ? "SIMULATED PIPELINE TEST" : `computed on ${x.proveedor}`}
                    </span>
                    <span className="ml-auto font-semibold text-text">{x.clasificacion ?? "no verdict"}</span>
                  </p>
                  {x.veredicto && <p className="mt-1 text-text-muted">{x.veredicto}</p>}
                  {x.metricas && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-text-muted hover:text-text">Raw metrics</summary>
                      <pre className="mt-1 max-h-72 overflow-auto rounded-lg bg-bg p-3 font-data text-[11px] text-text-muted">{JSON.stringify(x.metricas, (k, v) => (k === "dsr_aprox" ? undefined : v), 1)}</pre>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Fold>
        {experiments.map((e) => {
          const code = detail?.codigos.find((c) => c.id === e.id);
          return (
            <Fold key={e.id} title={`Experiment #${e.id}: configuration and code`} hint={date(e.created_at)}>
              <pre className="max-h-72 overflow-auto rounded-lg bg-bg p-3 font-data text-[11px] text-text-muted">{JSON.stringify(e.config, null, 2)}</pre>
              {code?.dataset_hash && <p className="mt-2 text-text-muted">Dataset hash: <code className="font-data">{code.dataset_hash}</code></p>}
              {code?.codigo_senal && (
                <>
                  <p className="mt-3 text-text-muted">
                    Signal code {code.desarrollo_ok ? "(accepted by the sandbox)" : "(rejected by the sandbox)"}
                    {!code.desarrollo_ok && code.desarrollo_error ? ` — ${code.desarrollo_error}` : ""}
                  </p>
                  <pre className="mt-1 max-h-96 overflow-auto rounded-lg bg-bg p-3 font-data text-[11px] text-text-muted">
                    <code>{`def senal(precios, volumen, parametros):\n${code.codigo_senal}`}</code>
                  </pre>
                </>
              )}
              {code?.codigo_comparacion && (
                <>
                  <p className="mt-3 text-text-muted">Forecast comparison code (treatment vs. base)</p>
                  <pre className="mt-1 max-h-96 overflow-auto rounded-lg bg-bg p-3 font-data text-[11px] text-text-muted">
                    <code>{`def comparar_pronostico(precios, volumen, macro, parametros):\n${code.codigo_comparacion}`}</code>
                  </pre>
                </>
              )}
            </Fold>
          );
        })}
        {detail && detail.confirmaciones.length > 0 && (
          <Fold title={`Out-of-sample confirmations (${detail.confirmaciones.length})`}>
            <ul className="divide-y divide-border">
              {detail.confirmaciones.map((c) => (
                <li key={c.id} className="flex flex-wrap gap-2 py-2">
                  <span className="text-text">
                    {c.periodo_desde} to {c.periodo_hasta}
                  </span>
                  <span className="ml-auto font-semibold text-text">{c.veredicto}</span>
                  {c.error && <span className="w-full text-text-muted">{c.error}</span>}
                </li>
              ))}
            </ul>
          </Fold>
        )}
        {notes.length > 0 && (
          <Fold title={`Notes the lab recorded (${notes.length})`}>
            <ul className="divide-y divide-border">
              {notes.map((n) => (
                <li key={n.id} className="py-2">
                  <p className="text-text-muted">{dateTime(n.created_at)}</p>
                  <p className="mt-0.5 text-text">{n.contenido}</p>
                </li>
              ))}
            </ul>
          </Fold>
        )}
        {owner && detail && (detail.intentos.length > 0 || detail.trabajos.length > 0) && (
          <Fold title="Attempts and compute jobs" hint="only you see this">
            <ul className="divide-y divide-border">
              {detail.intentos.map((i) => (
                <li key={`i${i.id}`} className="py-2">
                  <span className="text-text">Attempt {dateTime(i.created_at)}</span>{" "}
                  <span className="text-text-muted">
                    {i.tipo_falla ? (FAILURE_LABEL[i.tipo_falla] ?? i.tipo_falla) : i.resuelto_at ? "completed" : "open"}
                    {i.detalle ? ` — ${i.detalle}` : ""}
                  </span>
                </li>
              ))}
              {detail.trabajos.map((j) => (
                <li key={`j${j.id}`} className="py-2">
                  <span className="text-text">Job {dateTime(j.created_at)}</span>{" "}
                  <span className="text-text-muted">
                    {j.tipo} · {j.proveedor} · {j.estado} · ${Number(j.costo_usd || 0).toFixed(3)}
                    {j.error ? ` — ${j.error}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </Fold>
        )}
      </div>
    </section>
  );
}

function Fold({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <details className="panel p-4 text-xs">
      <summary className="cursor-pointer text-sm font-semibold text-text">
        {title}
        {hint && <span className="ml-2 text-xs font-normal text-text-muted">{hint}</span>}
      </summary>
      <div className="mt-3 min-w-0">{children}</div>
    </details>
  );
}

function Fact({ title, text }: { title: string; text: string | null }) {
  return (
    <div className="panel p-4">
      <h2 className="font-display text-sm font-semibold text-text">{title}</h2>
      <p className="mt-2 text-xs leading-relaxed text-text-muted">{text || "Not recorded."}</p>
    </div>
  );
}

function Row({ k, children }: { k: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="flex shrink-0 items-center gap-1 text-text-muted">{k}</dt>
      <dd className="min-w-0 break-words text-text sm:text-right">{children}</dd>
    </div>
  );
}
