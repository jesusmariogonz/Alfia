import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { NewsFeed } from "@/components/dashboard/news-feed";
import { MarketSentimentBanner } from "@/components/dashboard/market-sentiment-banner";
import { Disclaimer } from "@/components/ui/disclaimer";
import { isFreePlan, canUseChat } from "@/lib/plan";
import { computeDailyReport } from "@/lib/analytics/daily-report";
import { BullishBearishPoll } from "@/components/dashboard/bullish-bearish-poll";
import { RiskMeter } from "@/components/dashboard/risk-meter";
import { MarketSnapshotTable } from "@/components/dashboard/market-snapshot-table";
import { PulsoHero } from "@/components/dashboard/pulso-hero";
import { PulsoBanners } from "@/components/dashboard/pulso-banners";
import { MarketRegimeSection } from "@/components/dashboard/market-regime-section";
import { HomeScreenerSection } from "@/components/dashboard/home-screener-section";
import { PulsoCards } from "@/components/dashboard/pulso-cards";
import { WeeklyCalendarSection } from "@/components/dashboard/weekly-calendar-section";
import type { Profile, SentimentVote } from "@/types/database";

type QuickLink = {
  href: string;
  label: string;
  description: string;
  requiresAuth?: boolean;
  plusOnly?: boolean;
  proOnly?: boolean;
};

const QUICK_LINKS: QuickLink[] = [
  { href: "/portafolio", label: "Mi Portafolio", description: "Tus posiciones, riesgo y correlación reunidos", requiresAuth: true, plusOnly: true },
  { href: "/screener", label: "Screener", description: "Filtra activos por retorno y riesgo" },
  { href: "/watchlist", label: "Watchlist", description: "Sigue tus activos favoritos", requiresAuth: true },
  { href: "/chat", label: "Chat de inversión", description: "Pregunta y corre análisis a demanda", requiresAuth: true, proOnly: true },
];

/**
 * Pulso de mercado -- el contenido real de Alfia (sentimiento, riesgo,
 * noticias, screener/chat). Se usa tanto en "/" (visible sin cuenta,
 * dentro de PublicPreviewShell) como antes en /dashboard (con cuenta,
 * dentro de AppShell) -- misma vista, solo cambia qué tanto se desbloquea.
 */
export async function DashboardContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile: Profile | null = null;
  if (user) {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single<Profile>();
    profile = data ?? null;
  }

  const plan = profile?.plan ?? "free";
  const isFree = isFreePlan(plan);
  const hasChat = canUseChat(plan);
  const quickLinks = QUICK_LINKS.filter((l) => {
    if (l.plusOnly && isFree) return false;
    if (l.proOnly && !hasChat) return false;
    return true;
  });

  const today = new Intl.DateTimeFormat("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  const report = await computeDailyReport();
  const sentiment = report.sentiment;

  let myVote: "bullish" | "bearish" | null = null;
  let bullishCount = 0;
  let bearishCount = 0;
  if (user) {
    const today8601 = new Date().toISOString().slice(0, 10);
    const { data: todaysVotes } = await supabase
      .from("sentiment_votes")
      .select("*")
      .eq("vote_date", today8601)
      .returns<SentimentVote[]>();
    myVote = todaysVotes?.find((v) => v.user_id === user.id)?.vote ?? null;
    bullishCount = todaysVotes?.filter((v) => v.vote === "bullish").length ?? 0;
    bearishCount = todaysVotes?.filter((v) => v.vote === "bearish").length ?? 0;
  }

  return (
    <div className="flex min-w-0 flex-col gap-10">
      <PulsoHero />

      <section>
        <h1 className="font-display text-2xl font-semibold capitalize text-text">
          {today}
        </h1>

        <div className="mt-5 divide-y divide-border">
          {sentiment && <MarketSentimentBanner sentiment={sentiment} />}

          <div className="grid grid-cols-1 divide-border lg:grid-cols-2 lg:divide-x">
            <RiskMeter />
            <MarketSnapshotTable />
          </div>

          <div className="p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-medium text-text">
                Resumen del mercado
              </h2>
              <p className="text-xs text-text-muted">
                Actualizado: {new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            <ol className="mt-3 flex flex-col gap-1.5 text-sm leading-relaxed text-text-muted">
              {report.narrative.slice(0, 2).map((line, i) => (
                <li key={i}>{i + 1}. {line}</li>
              ))}
            </ol>

            {report.featured && (
              <div className="mt-4 border-t border-border pt-4">
                <p className="text-xs font-medium uppercase tracking-wide text-gold">
                  En detalle: {report.featured.symbol}
                </p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {report.featured.detail.map((line, i) => (
                    <p key={i} className="text-sm leading-relaxed text-text">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            )}

            <Link
              href="/reporte"
              className="mt-4 inline-block text-sm font-medium text-green-bright hover:underline"
            >
              Ver reporte completo →
            </Link>
            <Disclaimer className="mt-4" />
          </div>
        </div>
      </section>

      <MarketRegimeSection />

      <PulsoCards />

      <WeeklyCalendarSection />

      <section>
        <h2 className="font-display text-lg font-medium text-text">Analíticos</h2>
        <div className="mt-4 divide-y divide-border border-y border-border">
          {quickLinks.map((link) => (
            <Link
              key={link.href}
              href={!user && link.requiresAuth ? "/registro" : link.href}
              className="flex items-baseline justify-between gap-4 py-4 transition-colors hover:bg-surface-2"
            >
              <p className="font-display font-medium text-text">{link.label}</p>
              <p className="text-right text-xs text-text-muted">{link.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <PulsoBanners />
      </section>

      <section>
        <h2 className="font-display text-lg font-medium text-text">
          Noticias con sentimiento
        </h2>
        <div className="mt-4">
          <NewsFeed limit={isFree ? 1 : undefined} hero />
        </div>
      </section>

      <section>
        <BullishBearishPoll
          initialVote={myVote}
          initialBullish={bullishCount}
          initialBearish={bearishCount}
        />
      </section>

      <HomeScreenerSection />
    </div>
  );
}
