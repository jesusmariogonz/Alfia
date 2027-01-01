"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/provider";

export function InfoModal({
  title,
  children,
  label,
}: {
  title: string;
  children: React.ReactNode;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const en = useLocale() === "en";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label ?? (en ? "What is this?" : "¿Qué es esto?")}
        className="flex h-4 w-4 items-center justify-center rounded-full border border-border text-[10px] leading-none text-text-muted transition-colors hover:border-gold hover:text-gold"
      >
        i
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-md overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-display text-base font-medium text-text">{title}</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="shrink-0 text-xs font-medium text-text-muted hover:text-text"
              >
                {en ? "Close" : "Cerrar"}
              </button>
            </div>
            <div className="mt-3 text-sm leading-relaxed text-text-muted">{children}</div>
          </div>
        </div>
      )}
    </>
  );
}
