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

/** Agrupado para el menú móvil (secciones plegables, estilo Yahoo Finance). */
export const NAV_SECTIONS = [
  {
    key: "nav.sectionMercado",
    links: [
      { href: "/", key: "nav.resumen" },
      { href: "/reporte", key: "nav.reporte" },
      { href: "/research", key: "nav.research" },
      { href: "/screener", key: "nav.screener" },
      { href: "/chart-scan", key: "nav.chartScan" },
      { href: "/watchlist", key: "nav.watchlist" },
    ],
  },
  {
    key: "nav.sectionCuenta",
    links: [
      { href: "/portafolio", key: "nav.portafolio" },
      { href: "/cartera-demo", key: "nav.carteraDemo" },
      { href: "/chat", key: "nav.chat" },
      { href: "/creditos", key: "nav.creditos" },
      { href: "/ajustes", key: "nav.ajustes" },
    ],
  },
  {
    key: "nav.sectionAprende",
    links: [
      { href: "/aprende", key: "nav.aprende" },
      { href: "/aprende/glosario", key: "nav.glosario" },
      { href: "/aprende/tutoriales", key: "nav.tutoriales" },
    ],
  },
];
