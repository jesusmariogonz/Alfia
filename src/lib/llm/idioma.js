/* Todo el contenido generado por IA se escribe en inglés. */
export const REGLA_IDIOMA =
  "LANGUAGE: write every free-text value in English, even though these instructions are in Spanish. Keep JSON keys, code and fixed enum values exactly as specified.";

export function enIngles(system) {
  return system ? `${system}\n\n${REGLA_IDIOMA}` : REGLA_IDIOMA;
}
