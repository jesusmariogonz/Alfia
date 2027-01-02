export type Signal = "Comprar más" | "Mantener" | "Vigilar" | "Vender";

/**
 * Señal orientativa, no una recomendación de inversión: combina el Alfia
 * Score (riesgo + desempeño histórico) con el retorno anualizado y el
 * momentum reciente (cambio del día). Usada en Mi Portafolio; las claves se
 * traducen al mostrarse con SIGNAL_EN.
 */
export function computeSignal({
  alfiaScore,
  annualizedReturn,
  changePct,
}: {
  alfiaScore: number;
  annualizedReturn: number;
  changePct?: number;
}): Signal {
  if (alfiaScore >= 70 && annualizedReturn > 0 && (changePct === undefined || changePct >= 0)) {
    return "Comprar más";
  }
  if (alfiaScore >= 60 && annualizedReturn > 0) return "Mantener";
  if (alfiaScore < 35 && annualizedReturn < 0) return "Vender";
  return "Vigilar";
}

export const SIGNAL_EN: Record<Signal, string> = {
  "Comprar más": "Buy more",
  Mantener: "Hold",
  Vigilar: "Watch",
  Vender: "Sell",
};

export function signalTone(signal: Signal): string {
  if (signal === "Comprar más") return "text-data-up";
  if (signal === "Mantener") return "text-data-up";
  if (signal === "Vender") return "text-data-down";
  return "text-gold";
}

export function signalRationale(signal: Signal, symbol: string): string {
  switch (signal) {
    case "Comprar más":
      return `${symbol} has a solid score and return with recent momentum on its side: one of the strongest signals in the list.`;
    case "Mantener":
      return `${symbol} has a positive score and return over the last 2 years: no signal to exit the position.`;
    case "Vender":
      return `${symbol} combines a low score with a negative return: the worst mix of risk and performance in the covered universe.`;
    default:
      return `${symbol} shows no clear signal either way: worth watching closely before deciding.`;
  }
}
