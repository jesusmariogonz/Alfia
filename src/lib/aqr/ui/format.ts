/* Formatting shared by server and client components. Dates are rendered in
   UTC so the server and the browser print the same string. */

export const DASH = "—";

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function num(v: unknown, digits = 2): string {
  return finite(v) ? v.toFixed(digits) : DASH;
}

export function pct(v: unknown, digits = 1): string {
  return finite(v) ? `${(v * 100).toFixed(digits)}%` : DASH;
}

export function signedPct(v: unknown, digits = 1): string {
  return finite(v) ? `${v > 0 ? "+" : ""}${(v * 100).toFixed(digits)}%` : DASH;
}

export function signed(v: unknown, digits = 2): string {
  return finite(v) ? `${v > 0 ? "+" : ""}${v.toFixed(digits)}` : DASH;
}

export function date(v: string | Date | null | undefined): string {
  if (!v) return DASH;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return DASH;
  return d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}

export function dateTime(v: string | Date | null | undefined): string {
  if (!v) return DASH;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return DASH;
  return `${d.toLocaleString("en-US", { timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} UTC`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
