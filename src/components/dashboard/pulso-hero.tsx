import Link from "next/link";

const HORIZONTES = [
  { label: "Swing", desc: "Días → semanas", href: "/swing" },
  { label: "Position", desc: "Semanas → meses", href: "/position" },
  { label: "Long Term", desc: "Meses → años", href: "/long-term" },
];

const PERIODICAS = [
  { label: "Weekly Outlook", href: "/weekly-outlook" },
  { label: "Weekly Review", href: "/weekly-review" },
  { label: "Monthly Review", href: "/monthly-review" },
  { label: "Lo más importante de la semana", href: "/economia-semanal" },
  { label: "Lo que se espera", href: "/lo-que-se-espera" },
];

export function PulsoHero() {
  const fecha = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="flex flex-col items-center gap-6 border-b border-border pb-10 text-center">
      <span className="font-data text-xs uppercase tracking-widest text-text-muted">
        Market Pulse · {fecha}
      </span>
      <h1 className="max-w-2xl font-display text-4xl font-semibold leading-[1.05] tracking-tight text-text md:text-5xl">
        Qué pasó. Qué cambió. <span className="text-green-bright">Qué importa.</span>
      </h1>
      <p className="max-w-xl text-sm leading-relaxed text-text-muted">
        El sistema de inteligencia de mercados de Alfia — sin predicciones ni
        recomendaciones de compra/venta. Solo lo que necesitas para construir
        tu propio criterio, en tres horizontes: Swing, Position y Long Term.
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {HORIZONTES.map((h) => (
          <Link
            key={h.label}
            href={h.href}
            className="rounded-full border border-border px-4 py-2 text-xs text-text-muted transition-colors hover:border-green-bright hover:text-text"
          >
            <span className="font-medium text-text">{h.label}</span>
            <span className="ml-1.5">{h.desc}</span>
          </Link>
        ))}
        <Link
          href="/screener"
          className="rounded-full bg-green-bright px-4 py-2 text-xs font-medium text-bg hover:opacity-90"
        >
          Screener →
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {PERIODICAS.map((p) => (
          <Link
            key={p.label}
            href={p.href}
            className="rounded-full border border-border px-3 py-1.5 text-xs text-text-muted transition-colors hover:border-green-bright hover:text-text"
          >
            {p.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
