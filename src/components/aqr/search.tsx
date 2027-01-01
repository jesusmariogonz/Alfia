"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./icons";

export type SearchItem = { href: string; code: string; title: string; kind: string };

/** One box for hypotheses, experiments, strategies and papers. "/" focuses it. */
export function GlobalSearch({ items }: { items: SearchItem[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const matches = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return items.filter((i) => words.every((w) => `${i.code} ${i.title} ${i.kind}`.toLowerCase().includes(w))).slice(0, 8);
  }, [query, items]);

  const go = (item: SearchItem) => {
    setOpen(false);
    setQuery("");
    input.current?.blur();
    router.push(item.href);
  };

  return (
    <div className="relative w-full max-w-md">
      <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
      <input
        ref={input}
        role="combobox"
        aria-expanded={open && matches.length > 0}
        aria-controls="aqr-search-results"
        aria-label="Search research, strategies and papers"
        placeholder="Search hypotheses, strategies, papers"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && matches[active]) {
            go(matches[active]);
          } else if (e.key === "Escape") {
            input.current?.blur();
          }
        }}
        className="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-sm text-text placeholder:text-text-muted focus:border-primary"
      />
      {open && query.trim() && (
        <ul
          id="aqr-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-1 max-h-[60vh] overflow-auto rounded-lg border border-border bg-surface-2 p-1 shadow-2xl"
        >
          {matches.length === 0 && <li className="px-3 py-2 text-xs text-text-muted">Nothing matches “{query}”.</li>}
          {matches.map((m, i) => (
            <li key={m.href} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(m)}
                className={`flex w-full items-baseline gap-2 rounded-md px-3 py-2 text-left text-sm ${i === active ? "bg-primary/15" : ""}`}
              >
                <span className="shrink-0 font-data text-xs text-text-muted">{m.code}</span>
                <span className="min-w-0 flex-1 truncate text-text">{m.title}</span>
                <span className="shrink-0 text-[10px] uppercase tracking-wide text-text-muted">{m.kind}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
