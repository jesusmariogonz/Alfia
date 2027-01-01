export type Locale = "en" | "es";

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "alfia_locale";

/**
 * Diccionarios planos (clave con puntos) en vez de next-intl: Alfia es
 * mitad Server Components que hacen fetch de datos y mitad Client
 * Components, y un objeto plano + función t() funciona igual de simple
 * en ambos sin añadir una dependencia nueva ni configurar routing de
 * locale (la URL no cambia, solo una cookie).
 */
export const dictionaries: Record<Locale, Record<string, string>> = {
  en: {
    "nav.resumen": "Overview",
    "nav.reporte": "Daily report",
    "nav.research": "Research",
    "nav.portafolio": "My Portfolio",
    "nav.carteraDemo": "Demo portfolio",
    "nav.chat": "Investment chat",
    "nav.screener": "Screener",
    "nav.watchlist": "Watchlist",
    "nav.aprende": "Learn",
    "nav.glosario": "Glossary",
    "nav.tutoriales": "Tutorials",
    "nav.creditos": "Credits",
    "nav.ajustes": "Settings",
    "nav.sectionMercado": "Market",
    "nav.sectionCuenta": "My account",
    "nav.sectionAprende": "Learn",
    "nav.cerrarSesion": "Sign out",
    "nav.cerrarMenu": "Close menu",
    "nav.abrirMenu": "Open menu",
    "nav.precios": "Pricing",
    "nav.iniciarSesion": "Sign in",
    "nav.crearCuentaGratis": "Create free account",
    "marketStatus.abierto": "Market open",
    "marketStatus.cerrado": "Closed · opens",
    "preview.viendoSinCuenta": "You're viewing Alfia without an account.",
    "preview.registrateGratis": "Sign up for free",
    "preview.paraGuardar": "to save your portfolio and unlock the AI chat.",
    "preview.creaCuentaTexto": "Create a free account and start with 20 welcome credits.",
    "preview.crearCuentaGratis": "Create free account",
    "footer.disclaimer":
      "Alfia provides AI-generated content and interpretations for educational purposes. Nothing on this site constitutes financial, legal or tax advice, nor a recommendation to buy or sell any instrument. Investing carries risk of loss.",
    "footer.resumenSemanal": "Weekly summary by email",
    "footer.derechos": "All rights reserved.",
    "lang.switchTo": "Switch language",
  },
  es: {
    "nav.resumen": "Resumen",
    "nav.reporte": "Reporte diario",
    "nav.research": "Research",
    "nav.portafolio": "Mi Portafolio",
    "nav.carteraDemo": "Cartera demo",
    "nav.chat": "Chat de inversión",
    "nav.screener": "Screener",
    "nav.watchlist": "Watchlist",
    "nav.aprende": "Aprende",
    "nav.glosario": "Glosario",
    "nav.tutoriales": "Tutoriales",
    "nav.creditos": "Créditos",
    "nav.ajustes": "Ajustes",
    "nav.sectionMercado": "Mercado",
    "nav.sectionCuenta": "Mi cuenta",
    "nav.sectionAprende": "Aprende",
    "nav.cerrarSesion": "Cerrar sesión",
    "nav.cerrarMenu": "Cerrar menú",
    "nav.abrirMenu": "Abrir menú",
    "nav.precios": "Precios",
    "nav.iniciarSesion": "Iniciar sesión",
    "nav.crearCuentaGratis": "Crear cuenta gratis",
    "marketStatus.abierto": "Mercado abierto",
    "marketStatus.cerrado": "Cerrado · abre",
    "preview.viendoSinCuenta": "Estás viendo Alfia sin cuenta.",
    "preview.registrateGratis": "Regístrate gratis",
    "preview.paraGuardar": "para guardar tu portafolio y desbloquear el chat de IA.",
    "preview.creaCuentaTexto": "Crea tu cuenta gratis y empieza con 20 créditos de bienvenida.",
    "preview.crearCuentaGratis": "Crear cuenta gratis",
    "footer.disclaimer":
      "Alfia ofrece contenido e interpretaciones generadas por inteligencia artificial con fines educativos. Nada en este sitio constituye asesoría financiera, legal o fiscal, ni una recomendación de compra o venta de ningún instrumento. Invertir conlleva riesgo de pérdida.",
    "footer.resumenSemanal": "Resumen semanal por correo",
    "footer.derechos": "Todos los derechos reservados.",
    "lang.switchTo": "Cambiar idioma",
  },
};

export function translate(locale: Locale, key: string): string {
  return dictionaries[locale]?.[key] ?? dictionaries[DEFAULT_LOCALE][key] ?? key;
}
