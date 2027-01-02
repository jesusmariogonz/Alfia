/**
 * What each lesson's drawing shows (src/components/learn/diagrams.tsx). The
 * routine that writes the lesson gets it, so the text agrees with the picture.
 */
export const DIAGRAM_CAPTIONS: Record<string, string> = {
  "reading-candlesticks":
    "A green candle closes above where it opened; a red one closes below. The thick body spans open to close and the thin wicks reach the high and the low.",
  "support-and-resistance":
    "The price turns down three times near the same ceiling (resistance) and up three times near the same floor (support), then closes above resistance: a breakout.",
  "trends-and-moving-averages":
    "A rising price that zigzags, with its 10-period moving average: smoother, and always a few steps behind.",
  "what-volume-tells-you":
    "Price above, volume below. The first move above the ceiling comes on low volume and falls back; the second comes on high volume and holds.",
  vwap:
    "A session's price and its VWAP, the average price paid so far weighted by volume. The price starts above it and ends below it.",
};
