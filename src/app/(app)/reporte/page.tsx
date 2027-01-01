import { computeDailyReport } from "@/lib/analytics/daily-report";
import { MarketSentimentBanner } from "@/components/dashboard/market-sentiment-banner";
import { Disclaimer } from "@/components/ui/disclaimer";
import { UpdatedAt } from "@/components/dashboard/updated-at";
import { SectorAssetsList } from "@/components/dashboard/sector-assets-list";
import { createClient } from "@/lib/supabase/server";
import { translate } from "@/i18n/dictionaries";
import { getServerLocale } from "@/i18n/server";
import type { MarketBriefing, DailyDeepReport } from "@/types/database";

const BRIEFING_LABEL: Record<"es" | "en", Record<MarketBriefing["type"], string>> = {
  es: { apertura: "Apertura", intradia: "A media sesión", cierre: "Cierre" },
  en: { apertura: "Open", intradia: "Midday", cierre: "Close" },
};

function pct(n: number, digits = 1) {
  return `${n >= 0 ? "+" : ""}${(n * 100).toFixed(digits)}%`;
}

function tone(n: number) {
  return n >= 0 ? "text-data-up" : "text-data-down";
}

export default async function ReportePage() {
  const locale = await getServerLocale();
  const en = locale === "en";
  const L = (es: string, ingles: string) => (en ? ingles : es);
  const numberLocale = en ? "en-US" : "es";
  const report = await computeDailyReport(locale);
  const sectores = report.sectors.map((s) => ({ ...s, sector: translate(locale, `sector.${s.sector}`) }));

  const supabase = await createClient();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const today8601 = new Date().toISOString().slice(0, 10);

  const [{ data: briefings }, { data: deepReportRow }] = await Promise.all([
    supabase
      .from("market_briefings")
      .select("*")
      .gte("created_at", startOfDay.toISOString())
      .order("created_at", { ascending: true })
      .returns<MarketBriefing[]>(),
    supabase
      .from("daily_deep_reports")
      .select("*")
      .eq("report_date", today8601)
      .maybeSingle<DailyDeepReport>(),
  ]);

  const deep = deepReportRow?.content ?? null;

  const todayLabel = new Intl.DateTimeFormat(numberLocale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const lastBriefing = briefings && briefings.length > 0 ? briefings[briefings.length - 1] : null;
  const lastUpdatedIso = deepReportRow?.created_at ?? lastBriefing?.created_at ?? null;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-semibold capitalize text-text">
          {L("Reporte diario", "Daily report")} · {todayLabel}
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          {deep
            ? deep.hook
            : L(
                "Cierre del mercado, amplitud, sectores y sentimiento — generado con datos reales de precios. El análisis a fondo del día todavía no se ha generado.",
                "Market close, breadth, sectors and sentiment — built from real price data. Today's in-depth analysis has not been generated yet.",
              )}
        </p>
        <div className="mt-2">
          <UpdatedAt iso={lastUpdatedIso} />
        </div>
      </div>

      {report.sentiment && <MarketSentimentBanner sentiment={report.sentiment} />}

      {deep && deep.highlights.length > 0 && (
        <section>
          <h2 className="font-display text-lg font-medium text-text">{L("Lo más importante", "Key takeaways")}</h2>
          <div className="mt-4 p-6">
            <ul className="flex flex-col gap-2 text-sm leading-relaxed text-text">
              {deep.highlights.map((line, i) => (
                <li key={i}>· {line}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {briefings && briefings.length > 0 && (
        <section>
          <h2 className="font-display text-lg font-medium text-text">{L("Briefings de hoy", "Today's briefings")}</h2>
          <div className="mt-4 flex flex-col gap-4">
            {briefings.map((b) => (
              <div key={b.id} className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <p className="font-display font-medium text-text">{b.title}</p>
                  <span className="shrink-0 rounded-full border border-border px-2.5 py-0.5 text-xs text-text-muted">
                    {BRIEFING_LABEL[locale][b.type]}
                  </span>
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {b.content.map((paragraph, i) => (
                    <p key={i} className="text-sm leading-relaxed text-text-muted">
                      {paragraph}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-display text-lg font-medium text-text">{L("Índices principales", "Major indexes")}</h2>
        <div className="mt-4 grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          {report.indices.map((idx) => (
            <div key={idx.symbol} className="py-5 sm:px-6 sm:first:pl-0">
              <p className="font-data text-sm text-text-muted">{idx.symbol} · {idx.name}</p>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="font-data text-2xl font-semibold text-text">
                  ${idx.price.toLocaleString(numberLocale)}
                </span>
                <span className={`font-data text-sm font-medium ${tone(idx.dayChangePct)}`}>
                  {pct(idx.dayChangePct, 2)} {L("hoy", "today")}
                </span>
              </div>
              <p className={`mt-1 text-xs ${tone(idx.weekChangePct)}`}>
                {pct(idx.weekChangePct, 2)} {L("en la última semana", "over the last week")}
              </p>
            </div>
          ))}
        </div>
      </section>

      {deep && deep.themes.length > 0 ? (
        <section>
          <h2 className="font-display text-lg font-medium text-text">{L("Los temas que movieron al mercado", "The themes that moved the market")}</h2>
          <div className="mt-4 flex flex-col gap-4 p-6">
            {deep.themes.map((paragraph, i) => (
              <p key={i} className="text-sm leading-relaxed text-text">
                {paragraph}
              </p>
            ))}
            <Disclaimer className="mt-2" />
          </div>
        </section>
      ) : (
        <section>
          <h2 className="font-display text-lg font-medium text-text">{L("Qué pasó y qué esperar", "What happened and what to watch")}</h2>
          <div className="mt-4 p-6">
            <ol className="flex flex-col gap-2 text-sm leading-relaxed text-text-muted">
              {report.narrative.map((line, i) => (
                <li key={i}>{i + 1}. {line}</li>
              ))}
            </ol>
            <Disclaimer className="mt-4" />
          </div>
        </section>
      )}

      {report.featured && (
        <section>
          <h2 className="font-display text-lg font-medium text-text">
            {L("En detalle", "In detail")}: {report.featured.symbol} · {report.featured.name}
          </h2>
          <div className="mt-4 rounded-xl border border-gold/30 bg-gold/5 p-6">
            <div className="flex flex-col gap-2">
              {report.featured.detail.map((line, i) => (
                <p key={i} className="text-sm leading-relaxed text-text">
                  {line}
                </p>
              ))}
            </div>
            {report.featured.relatedNews && (
              <a
                href={report.featured.relatedNews.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block text-sm font-medium text-gold hover:underline"
              >
                {L("Leer la nota completa →", "Read the full story →")}
              </a>
            )}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-display text-lg font-medium text-text">{L("Sectores", "Sectors")}</h2>
        {deep?.sectorTake && (
          <p className="mt-3 text-sm leading-relaxed text-text-muted">{deep.sectorTake}</p>
        )}
        <p className="mt-1 text-xs text-text-muted">
          {L("Toca un sector para ver qué activos lo componen y cómo les fue hoy.", "Tap a sector to see its assets and how they did today.")}
        </p>
        <SectorAssetsList sectors={sectores} />
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <h2 className="font-display text-lg font-medium text-text">{L("Mayores avances", "Top gainers")}</h2>
          <div className="mt-4 flex flex-col gap-2">
            {report.topMovers.map((m) => (
              <div key={m.symbol} className="flex items-center justify-between border-b border-border py-2.5">
                <span className="text-sm text-text">{m.symbol} · {m.name}</span>
                <span className={`font-data text-sm font-medium ${tone(m.dayChangePct)}`}>{pct(m.dayChangePct, 2)}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2 className="font-display text-lg font-medium text-text">{L("Mayores caídas", "Top decliners")}</h2>
          <div className="mt-4 flex flex-col gap-2">
            {report.bottomMovers.map((m) => (
              <div key={m.symbol} className="flex items-center justify-between border-b border-border py-2.5">
                <span className="text-sm text-text">{m.symbol} · {m.name}</span>
                <span className={`font-data text-sm font-medium ${tone(m.dayChangePct)}`}>{pct(m.dayChangePct, 2)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h2 className="font-display text-lg font-medium text-text">{L("Refugio y materias primas", "Safe havens and commodities")}</h2>
        <div className="mt-4 grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="py-5 sm:px-6 sm:first:pl-0">
            <p className="text-xs text-text-muted">{L("Bonos largo plazo (TLT)", "Long-term bonds (TLT)")}</p>
            <p className={`mt-1 font-data text-lg font-semibold ${report.bondChangePct !== null ? tone(report.bondChangePct) : "text-text"}`}>
              {report.bondChangePct !== null ? pct(report.bondChangePct, 2) : "—"}
            </p>
          </div>
          <div className="py-5 sm:px-6">
            <p className="text-xs text-text-muted">{L("Oro (GLD)", "Gold (GLD)")}</p>
            <p className={`mt-1 font-data text-lg font-semibold ${report.goldChangePct !== null ? tone(report.goldChangePct) : "text-text"}`}>
              {report.goldChangePct !== null ? pct(report.goldChangePct, 2) : "—"}
            </p>
          </div>
          <div className="py-5 sm:px-6">
            <p className="text-xs text-text-muted">{L("Petróleo (USO)", "Oil (USO)")}</p>
            <p className={`mt-1 font-data text-lg font-semibold ${report.oilChangePct !== null ? tone(report.oilChangePct) : "text-text"}`}>
              {report.oilChangePct !== null ? pct(report.oilChangePct, 2) : "—"}
            </p>
          </div>
        </div>
      </section>

      {deep && (
        <>
          {deep.lectura.length > 0 && (
            <section>
              <h2 className="font-display text-lg font-medium text-text">{L("Mi lectura del mercado", "My market read")}</h2>
              <div className="mt-4 flex flex-col gap-5">
                {deep.lectura.map((qa, i) => (
                  <div key={i}>
                    <p className="font-display text-sm font-medium text-text">{qa.question}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-text-muted">{qa.answer}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {deep.swingTake.length > 0 && (
              <div>
                <h2 className="font-display text-lg font-medium text-text">{L("Enfoque para swing trading", "Swing trading focus")}</h2>
                <div className="mt-4 flex flex-col gap-2 p-5">
                  {deep.swingTake.map((p, i) => (
                    <p key={i} className="text-sm leading-relaxed text-text-muted">
                      {p}
                    </p>
                  ))}
                </div>
              </div>
            )}
            {deep.longTermTake.length > 0 && (
              <div>
                <h2 className="font-display text-lg font-medium text-text">{L("Enfoque para largo plazo", "Long-term focus")}</h2>
                <div className="mt-4 flex flex-col gap-2 p-5">
                  {deep.longTermTake.map((p, i) => (
                    <p key={i} className="text-sm leading-relaxed text-text-muted">
                      {p}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </section>

          {deep.calendar.length > 0 && (
            <section>
              <h2 className="font-display text-lg font-medium text-text">{L("Qué vigilar próximamente", "What to watch next")}</h2>
              <div className="mt-4 flex flex-col gap-2 p-6">
                {deep.calendar.map((line, i) => (
                  <p key={i} className="text-sm leading-relaxed text-text-muted">
                    · {line}
                  </p>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="font-display text-lg font-medium text-text">{L("Conclusión", "Conclusion")}</h2>
            <p className="mt-4 text-sm leading-relaxed text-text-muted">{deep.conclusion}</p>
          </section>

          {deep.keyIdeas.length > 0 && (
            <section>
              <h2 className="font-display text-lg font-medium text-text">{L("Ideas clave para el inversionista", "Key ideas for investors")}</h2>
              <div className="mt-4 flex flex-col gap-3">
                {deep.keyIdeas.map((idea, i) => (
                  <div key={i} className="rounded-lg border border-gold/30 bg-gold/5 px-4 py-3 text-sm leading-relaxed text-text">
                    {idea}
                  </div>
                ))}
              </div>
              <Disclaimer className="mt-4" />
            </section>
          )}
        </>
      )}
    </div>
  );
}
