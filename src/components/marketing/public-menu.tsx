"use client";

import { useState } from "react";
import Link from "next/link";
import { MAIN_LINKS } from "@/components/dashboard/nav-links";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { useT } from "@/i18n/provider";

/** Hamburguesa de las páginas públicas en pantallas angostas. */
export function PublicMenu({ signedIn = false }: { signedIn?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t("nav.cerrarMenu") : t("nav.abrirMenu")}
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text"
      >
        {open ? (
          <span aria-hidden className="text-xl leading-none">×</span>
        ) : (
          <span aria-hidden className="flex flex-col gap-1">
            <span className="block h-0.5 w-5 bg-text" />
            <span className="block h-0.5 w-5 bg-text" />
            <span className="block h-0.5 w-5 bg-text" />
          </span>
        )}
      </button>
      {open && (
        <nav className="absolute inset-x-0 top-full flex flex-col border-b border-border bg-surface px-4 py-2">
          {MAIN_LINKS.map((link) => (
            <Link key={link.href} href={link.href} onClick={close} className="rounded-lg px-3 py-3 text-base font-medium text-text hover:bg-surface-2">
              {t(link.key)}
            </Link>
          ))}
          <div className="mt-2 flex items-center justify-between border-t border-border px-3 py-3">
            {signedIn ? (
              <span />
            ) : (
              <Link href="/login" onClick={close} className="text-sm text-text-muted hover:text-text">
                {t("nav.iniciarSesion")}
              </Link>
            )}
            <LanguageSwitcher />
          </div>
        </nav>
      )}
    </div>
  );
}
