export const NAV_LINKS = [
  { href: "/", key: "nav.resumen" },
  { href: "/reporte", key: "nav.reporte" },
  { href: "/research", key: "nav.research" },
  { href: "/portafolio", key: "nav.portafolio" },
  { href: "/cartera-demo", key: "nav.carteraDemo" },
  { href: "/chat", key: "nav.chat" },
  { href: "/screener", key: "nav.screener" },
  { href: "/chart-scan", key: "nav.chartScan" },
  { href: "/watchlist", key: "nav.watchlist" },
  { href: "/aprende", key: "nav.aprende" },
  { href: "/creditos", key: "nav.creditos" },
  { href: "/ajustes", key: "nav.ajustes" },
];

/** El menú de arriba (visitantes) y la hamburguesa del celular. */
export const MAIN_LINKS = [
  { href: "/", key: "nav.marketPulse" },
  { href: "/research", key: "nav.quantumResearch" },
  { href: "/chart-scan", key: "nav.chartScan" },
  { href: "/notas", key: "nav.notas" },
  { href: "/aprende", key: "nav.aprende" },
];

/** El resto, plegado bajo "More" en la hamburguesa de quien inició sesión. */
export const MORE_LINKS = NAV_LINKS.filter((l) => !MAIN_LINKS.some((m) => m.href === l.href));
