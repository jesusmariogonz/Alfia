import { DIAGRAM_CAPTIONS } from "@/lib/content/diagram-captions";

/* Drawings for the chart lessons. The prices are made up; averages are computed from them. */

const W = 360;
const UP = "var(--data-up)";
const DOWN = "var(--data-down)";
const MUTED = "var(--text-muted)";

/** Maps values to a horizontal band of the drawing. */
function scale(values: number[], top: number, bottom: number, left = 8, right = W - 8) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return {
    x: (i: number, count = values.length) => left + (i * (right - left)) / (count - 1),
    y: (v: number) => bottom - ((v - min) / (max - min)) * (bottom - top),
  };
}

const path = (points: [number, number][]) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

function Label({ x, y, children, color = MUTED, anchor = "start" }: { x: number; y: number; children: React.ReactNode; color?: string; anchor?: "start" | "middle" | "end" }) {
  return (
    <text x={x} y={y} fill={color} fontSize={12} textAnchor={anchor}>
      {children}
    </text>
  );
}

const Line = ({ d, color = "var(--text)", dashed = false }: { d: string; color?: string; dashed?: boolean }) => (
  <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeDasharray={dashed ? "6 4" : undefined} />
);

function Candlesticks() {
  const candle = (x: number, color: string, name: string, [top, bottom]: [string, string]) => (
    <g>
      <line x1={x} x2={x} y1={34} y2={196} stroke={color} strokeWidth={2} />
      <rect x={x - 16} y={70} width={32} height={90} rx={3} fill={color} />
      {([["High", 34], [top, 70], [bottom, 160], ["Low", 196]] as const).map(([label, y]) => (
        <g key={label}>
          <line x1={x + 20} x2={x + 38} y1={y} y2={y} stroke={MUTED} strokeDasharray="3 3" />
          <Label x={x + 42} y={y + 4}>{label}</Label>
        </g>
      ))}
      <Label x={x} y={220} anchor="middle" color="var(--text)">{name}</Label>
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} 230`}>
      {candle(70, UP, "Price went up", ["Close", "Open"])}
      {candle(240, DOWN, "Price went down", ["Open", "Close"])}
    </svg>
  );
}

function SupportResistance() {
  const prices = [104, 110, 120, 108, 100, 109, 119.5, 111, 100.5, 108, 120, 110, 100, 112, 119, 127, 131];
  const s = scale(prices, 24, 172);
  return (
    <svg viewBox={`0 0 ${W} 196`}>
      {([[120, DOWN], [100, UP]] as const).map(([level, color]) => (
        <line key={level} x1={8} x2={W - 8} y1={s.y(level)} y2={s.y(level)} stroke={color} strokeWidth={1.5} strokeDasharray="6 4" />
      ))}
      <Line d={path(prices.map((p, i) => [s.x(i), s.y(p)]))} />
      <Label x={8} y={s.y(120) - 8} color={DOWN}>Resistance</Label>
      <Label x={8} y={s.y(100) + 18} color={UP}>Support</Label>
      <Label x={W - 8} y={14} anchor="end" color="var(--text)">Breakout</Label>
    </svg>
  );
}

function MovingAverage() {
  const prices = [100, 103, 101, 105, 104, 108, 105, 103, 107, 111, 109, 114, 112, 110, 115, 119, 116, 121, 118, 117, 122, 126, 123, 128];
  const n = 10;
  const average = prices.slice(n - 1).map((_, i) => prices.slice(i, i + n).reduce((a, b) => a + b, 0) / n);
  const s = scale(prices, 30, 180);
  return (
    <svg viewBox={`0 0 ${W} 196`}>
      <Line d={path(prices.map((p, i) => [s.x(i), s.y(p)]))} />
      <Line d={path(average.map((v, i) => [s.x(i + n - 1, prices.length), s.y(v)]))} color="var(--gold)" />
      <line x1={8} x2={26} y1={14} y2={14} stroke="var(--text)" strokeWidth={2} />
      <Label x={32} y={18}>Price</Label>
      <line x1={80} x2={98} y1={14} y2={14} stroke="var(--gold)" strokeWidth={2} />
      <Label x={104} y={18}>10-period average</Label>
    </svg>
  );
}

function Volume() {
  const prices = [102, 105, 108, 104, 106, 112, 108, 103, 105, 107, 106, 109, 115, 119, 122];
  const volume = [40, 35, 38, 30, 28, 30, 26, 34, 24, 27, 30, 45, 100, 78, 66];
  const s = scale(prices, 44, 132);
  const ceiling = s.y(110);
  const bar = (i: number) => (i === 5 || i === 12 ? "var(--text)" : "var(--border)");
  return (
    <svg viewBox={`0 0 ${W} 236`}>
      <line x1={8} x2={W - 8} y1={ceiling} y2={ceiling} stroke="var(--gold)" strokeWidth={1.5} strokeDasharray="6 4" />
      <Line d={path(prices.map((p, i) => [s.x(i), s.y(p)]))} />
      <Label x={s.x(5)} y={22} anchor="middle">Weak: falls back</Label>
      <Label x={W - 8} y={22} anchor="end" color="var(--text)">Strong: holds</Label>
      {volume.map((v, i) => (
        <rect key={i} x={8 + (i * (W - 16)) / volume.length + 3} y={214 - v * 0.62} width={(W - 16) / volume.length - 6} height={v * 0.62} rx={2} fill={bar(i)} />
      ))}
      <Label x={8} y={229}>Volume</Label>
    </svg>
  );
}

function Vwap() {
  const prices = [100, 103, 106, 105, 108, 107, 109, 106, 104, 105, 102, 100, 101, 98, 97, 99];
  const volume = [90, 70, 60, 40, 35, 30, 30, 45, 55, 35, 50, 60, 35, 55, 65, 80];
  let paid = 0;
  let traded = 0;
  const vwap = prices.map((p, i) => {
    paid += p * volume[i];
    traded += volume[i];
    return paid / traded;
  });
  const s = scale(prices, 30, 180);
  const points = (values: number[]): [number, number][] => values.map((v, i) => [s.x(i), s.y(v)]);
  return (
    <svg viewBox={`0 0 ${W} 196`}>
      <Line d={path(points(prices))} />
      <Line d={path(points(vwap))} color="var(--accent)" />
      <line x1={8} x2={26} y1={14} y2={14} stroke="var(--text)" strokeWidth={2} />
      <Label x={32} y={18}>Price</Label>
      <line x1={80} x2={98} y1={14} y2={14} stroke="var(--accent)" strokeWidth={2} />
      <Label x={104} y={18}>VWAP</Label>
    </svg>
  );
}

const DRAWINGS: Record<string, () => React.ReactNode> = {
  "reading-candlesticks": Candlesticks,
  "support-and-resistance": SupportResistance,
  "trends-and-moving-averages": MovingAverage,
  "what-volume-tells-you": Volume,
  vwap: Vwap,
};

export function LessonDiagram({ slug }: { slug: string }) {
  const Drawing = DRAWINGS[slug];
  if (!Drawing) return null;
  return (
    <figure className="mt-6 rounded-xl border border-border bg-surface p-4">
      <div role="img" aria-label={DIAGRAM_CAPTIONS[slug]} className="mx-auto max-w-md">
        <Drawing />
      </div>
      <figcaption className="mt-3 text-xs leading-relaxed text-text-muted">
        {DIAGRAM_CAPTIONS[slug]} Illustration with made-up prices.
      </figcaption>
    </figure>
  );
}
