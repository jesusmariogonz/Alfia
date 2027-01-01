"use client";

import { useId, useState } from "react";
import { GLOSSARY, type TermKey } from "@/lib/aqr/ui/glossary";

/** Small "?" that explains a term on hover, focus or tap. */
export function Info({ term, text, label }: { term?: TermKey; text?: string; label?: string }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const id = useId();
  const help = text ?? (term ? GLOSSARY[term].help : "");
  const name = label ?? (term ? GLOSSARY[term].label : "this");

  // Fixed positioning keeps the bubble inside the viewport and out of any
  // scrolling container.
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setPos({ x: Math.max(12, Math.min(r.left - 110, window.innerWidth - 252)), y: r.bottom + 8 });
  };

  return (
    <span className="inline-flex">
      <button
        type="button"
        aria-label={`What is ${name}?`}
        aria-describedby={pos ? id : undefined}
        onMouseEnter={(e) => show(e.currentTarget)}
        onMouseLeave={() => setPos(null)}
        onFocus={(e) => show(e.currentTarget)}
        onBlur={() => setPos(null)}
        onKeyDown={(e) => e.key === "Escape" && setPos(null)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          show(e.currentTarget);
        }}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border text-[10px] leading-none text-text-muted hover:border-primary hover:text-text"
      >
        ?
      </button>
      {pos && (
        <span
          role="tooltip"
          id={id}
          style={{ left: pos.x, top: pos.y }}
          className="fixed z-50 w-60 rounded-lg border border-border bg-bg p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-text shadow-xl"
        >
          {help}
        </span>
      )}
    </span>
  );
}
