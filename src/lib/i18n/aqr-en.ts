import "server-only";
import { createHash } from "node:crypto";
import translations from "./aqr-en.json";
import { applyRules, norm } from "./aqr-en-rules";

/**
 * English at display time for research text stored in Spanish. Nothing in the
 * database changes: known passages are looked up by the hash of their text and
 * template phrases are rewritten by rule. Anything unknown is shown as stored.
 * Research logic must keep reading the original text, so translate last.
 */
const MAP = translations as Record<string, string>;
const CODE = /Código de señal (que falló|se estaba probando):/;
const memo = new Map<string, string>();

const find = (text: string) => MAP[createHash("sha1").update(norm(text)).digest("hex").slice(0, 12)];

function passage(text: string): string {
  const t = text.trim();
  if (!t) return text;
  const direct = find(t);
  if (direct) return direct;
  const prefixed = /^(AQR-[\d.v]+: )([\s\S]*)$/.exec(t);
  if (prefixed) return prefixed[1] + passage(prefixed[2]);
  const ruled = applyRules(t);
  const known = find(ruled);
  if (known) return known;
  if (!t.includes("\n")) return ruled;
  return t.split(/(\n+)/).map((part) => (part.trim() ? (find(part) ?? applyRules(part)) : part)).join("");
}

export function en(text: string): string {
  // Single words are codes and enum values; private inbox notes stay as they are.
  if (!text || !text.trim().includes(" ") || /Buzón:/.test(text)) return text;
  const seen = memo.get(text);
  if (seen !== undefined) return seen;
  const cut = text.search(CODE);
  const out = cut < 0 ? passage(text) : `${cut ? `${passage(text.slice(0, cut))} ` : ""}${applyRules(text.slice(cut))}`;
  if (memo.size > 20000) memo.clear();
  memo.set(text, out);
  return out;
}

/** The same over every string inside arrays and plain objects. */
export function enDeep<T>(value: T): T {
  if (typeof value === "string") return en(value) as T;
  if (Array.isArray(value)) return Array.from(value, (item) => enDeep(item)) as T;
  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, enDeep(v)])) as T;
    }
  }
  return value;
}
