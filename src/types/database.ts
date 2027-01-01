export type Plan = "free" | "basico" | "pro";

export type CreditReason =
  | "bienvenida"
  | "suscripcion"
  | "compra_paquete"
  | "consumo_ia"
  | "ajuste_manual";

export type QueryType =
  | "chat"
  | "resumen_diario"
  | "montecarlo"
  | "comparador"
  | "screener"
  | "backtest"
  | "recomendacion";

export type ResearchExperiment = {
  id: string;
  source: "aqr" | "pulso-research-lab";
  external_id: string;
  codigo: string;
  nombre: string;
  clasificacion: string | null;
  clasificacion_razon: string | null;
  universo: string[] | null;
  n_universo: number | null;
  series_macro: string[] | null;
  metricas: Record<string, unknown> | null;
  creado_el: string | null;
  synced_at: string;
};

export type Currency = "usd" | "mxn";

export type Profile = {
  id: string;
  email: string;
  plan: Plan;
  credit_balance: number;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  currency_pref: Currency;
  created_at: string;
  updated_at: string;
};

export type WatchlistItem = {
  id: string;
  user_id: string;
  symbol: string;
  invested_usd: number | null;
  alert_threshold_pct: number | null;
  alert_reference_price: number | null;
  alert_last_triggered_at: string | null;
  created_at: string;
};

export type DemoPosition = {
  id: string;
  user_id: string;
  symbol: string;
  shares: number;
  entry_price: number;
  demo_amount_usd: number;
  stop_loss_price: number | null;
  take_profit_price: number | null;
  status: "abierta" | "cerrada";
  closed_at: string | null;
  closed_price: number | null;
  created_at: string;
};

export type Tutorial = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  content: string[];
  published_at: string;
  created_at: string;
};

export type SentimentVote = {
  id: string;
  user_id: string;
  vote_date: string;
  vote: "bullish" | "bearish";
  created_at: string;
};

export type BriefingType = "apertura" | "intradia" | "cierre";

export type DeepReportContent = {
  hook: string;
  highlights: string[];
  themes: string[];
  sectorTake: string;
  lectura: { question: string; answer: string }[];
  swingTake: string[];
  longTermTake: string[];
  calendar: string[];
  conclusion: string;
  keyIdeas: string[];
};

export type DailyDeepReport = {
  id: string;
  report_date: string;
  content: DeepReportContent;
  created_at: string;
};

export type MarketBriefing = {
  id: string;
  type: BriefingType;
  title: string;
  content: string[];
  refers_to: string | null;
  created_at: string;
};

export type RegimeDimension = { simbolo: "↑" | "↓" | "→"; nota: string };

export type MarketRegimeScorecard = {
  trend: RegimeDimension;
  breadth: RegimeDimension;
  momentum: RegimeDimension;
  volatility: RegimeDimension;
  rates: RegimeDimension;
  usd: RegimeDimension;
};

export type MarketRegimeReport = {
  id: string;
  report_date: string;
  que_importo_hoy: string;
  scorecard: MarketRegimeScorecard;
  swing: string;
  position: string;
  long_term: string;
  /** Caché de la traducción al inglés (que_importo_hoy/swing/position/long_term),
   *  generada bajo demanda -- ver src/lib/i18n/traducir-contenido.ts. `null` hasta
   *  que alguien pide esta pieza en locale "en" por primera vez. */
  contenido_en:
    | (Pick<MarketRegimeReport, "que_importo_hoy" | "swing" | "position" | "long_term"> & {
        /** Notas del scorecard en inglés, por dimensión. */
        scorecard_notas?: Partial<Record<keyof MarketRegimeScorecard, string>>;
      })
    | null;
  created_at: string;
};

export type PulsoReportTipo =
  | "weekly_outlook"
  | "weekly_review"
  | "monthly_review"
  | "economia_semanal"
  | "lo_que_se_espera";

export type PulsoPostura = {
  pregunta: string;
  aFavor: string;
  enContra: string;
};

/** Una fila de calendario (evento macro, resultados, proyección) con
 *  fecha real y palabras clave para encontrar después la nota que le dio
 *  seguimiento (ver `encontrarNotaParaEvento`). */
export type EventoCalendario = {
  fecha: string; // YYYY-MM-DD
  hora?: string; // ej. "8:30am ET"
  evento: string;
  claveBusqueda?: string[];
};

/** Forma de `contenido` para weekly_outlook y weekly_review. */
export type PulsoWeeklyContenido = {
  resumen: string;
  marketRegime: string;
  swing: string;
  position: string;
  longTerm: string;
  queCambio: string;
  fuentesDatos: string;
  /** Solo en weekly_outlook -- calendario macro y de resultados de la
   *  semana que entra, con fecha confirmada cuando existe; si no hay
   *  fuente confiable, viene vacío en vez de inventar fechas.
   *  `string` solo por compatibilidad con piezas publicadas antes de
   *  que esto fuera una tabla estructurada. */
  calendarioEconomico?: EventoCalendario[] | string;
  calendarioResultados?: EventoCalendario[] | string;
};

/** Forma de `contenido` para monthly_review. */
export type PulsoMonthlyContenido = {
  resumen: string;
  marketRegime: string;
  swing: string;
  position: string;
  /** Thesis Tracker: tesis anterior, nueva info, qué cambió, evidencia. */
  longTerm: string;
  queCambio: string;
  fuentesDatos: string;
};

/** Forma de `contenido` para economia_semanal. */
export type PulsoEconomiaContenido = {
  resumen: string;
  panorama: string;
  temasQueMovieron: string;
  lecturaPersonal: string;
  conceptoTitulo: string;
  conceptoTexto: string;
  ideasClave: string[];
  fuentesDatos: string;
};

/** Forma de `contenido` para lo_que_se_espera. */
export type PulsoEsperaContenido = {
  bajada: string;
  /** `string[]` solo por compatibilidad con piezas publicadas antes de
   *  que esto fuera una tabla estructurada. */
  proyecciones: EventoCalendario[] | string[];
  conceptoTitulo: string;
  conceptoTexto: string;
  cierre: string;
  fuentesDatos: string;
};

export type PulsoReport = {
  id: string;
  tipo: PulsoReportTipo;
  periodo_inicio: string;
  periodo_fin: string;
  contenido:
    | PulsoWeeklyContenido
    | PulsoMonthlyContenido
    | PulsoEconomiaContenido
    | PulsoEsperaContenido;
  /** Caché de la traducción al inglés de `contenido`, generada bajo demanda --
   *  ver src/lib/i18n/traducir-contenido.ts. `null` hasta que alguien pide esta
   *  pieza en locale "en" por primera vez. */
  contenido_en: PulsoReport["contenido"] | null;
  postura: PulsoPostura | null;
  cover_url: string | null;
  created_at: string;
};

/** Título y descripción corta por tipo, para el archivo de notas. */
export function PULSO_TIPO_INFO(
  t: (key: string) => string,
): Record<PulsoReportTipo, { titulo: string; href: string }> {
  return {
    weekly_outlook: { titulo: "Weekly Outlook", href: "/weekly-outlook" },
    weekly_review: { titulo: "Weekly Review", href: "/weekly-review" },
    monthly_review: { titulo: "Monthly Review", href: "/monthly-review" },
    economia_semanal: { titulo: t("periodic.economiaSemanal"), href: "/economia-semanal" },
    lo_que_se_espera: { titulo: t("periodic.loQueSeEspera"), href: "/lo-que-se-espera" },
  };
}

export type NewsItem = {
  id: string;
  external_id: string;
  title: string;
  url: string;
  source: string;
  summary: string | null;
  sentiment: "positivo" | "negativo" | "neutral";
  image_url: string | null;
  published_at: string;
  created_at: string;
};

export type CreditTransaction = {
  id: string;
  user_id: string;
  amount: number;
  balance_after: number;
  reason: CreditReason;
  metadata: Record<string, unknown>;
  created_at: string;
};
