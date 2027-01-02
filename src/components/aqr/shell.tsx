"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PublicMenu } from "@/components/marketing/public-menu";
import { Icon, type IconName } from "./icons";
import { GlobalSearch, type SearchItem } from "./search";

const SECTIONS: { href: string; label: string; short: string; icon: IconName }[] = [
  { href: "/research", label: "Command Center", short: "Command", icon: "overview" },
  { href: "/research/discovery", label: "Discovery", short: "Discovery", icon: "search" },
  { href: "/research/map", label: "Research Map", short: "Map", icon: "map" },
  { href: "/research/evidence", label: "Evidence Library", short: "Evidence", icon: "evidence" },
  { href: "/research/lab", label: "Experiments", short: "Experiments", icon: "lab" },
  { href: "/research/validation", label: "Validation", short: "Validation", icon: "check" },
  { href: "/research/learning", label: "Learning", short: "Learning", icon: "intelligence" },
  { href: "/research/strategies", label: "Strategy Vault", short: "Vault", icon: "strategies" },
  { href: "/research/technical", label: "Technical", short: "Technical", icon: "technical" },
];

/** Pages reached from the Technical section. */
const TECHNICAL = ["control", "modelos", "explorador", "conocimiento", "bitacora", "paper-trading", "resumen-semanal", "papers"];

/** Keeps the current section visible in the scrolling bar on phones. */
const scrollToActive = (el: HTMLAnchorElement | null) => {
  if (el?.parentElement) el.parentElement.scrollLeft = el.offsetLeft - el.parentElement.clientWidth / 2 + el.clientWidth / 2;
};

function isActive(path: string, href: string) {
  if (href === "/research") return path === href;
  if (href === "/research/technical") {
    return path.startsWith(href) || TECHNICAL.some((p) => path.startsWith(`/research/${p}`));
  }
  if (href === "/research/strategies" && path.startsWith("/research/performance")) return true;
  if (href === "/research/learning" && path.startsWith("/research/intelligence")) return true;
  return path.startsWith(href);
}

export function AqrShell({
  search,
  signedIn,
  children,
}: {
  search: SearchItem[];
  signedIn: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();

  return (
    <div className="aqr flex">
      <a href="#aqr-main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-bg">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-screen w-20 shrink-0 flex-col overflow-y-auto border-r border-border bg-surface/60 md:flex lg:w-56">
        <Link href="/research" className="flex items-center gap-3 px-4 py-5 lg:px-5">
          <Mark />
          <span className="hidden leading-tight lg:block">
            <span className="block font-display text-sm font-semibold text-text">Autonomous Quantum</span>
            <span className="block text-[11px] uppercase tracking-[0.2em] text-text-muted">Research</span>
          </span>
        </Link>
        <nav aria-label="AQR sections" className="flex flex-1 flex-col gap-1 px-2 lg:px-3">
          {SECTIONS.map((s) => {
            const on = isActive(path, s.href);
            return (
              <Link
                key={s.href}
                href={s.href}
                aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2.5 text-[10px] transition-colors lg:flex-row lg:gap-3 lg:px-3 lg:text-sm ${
                  on ? "bg-primary/15 text-text" : "text-text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                <Icon name={s.icon} className={on ? "text-primary" : ""} />
                <span className="lg:hidden">{s.short}</span>
                <span className="hidden lg:inline">{s.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="px-2 pb-4 lg:px-3">
          <Link href="/" className="flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs text-text-muted hover:text-text lg:justify-start">
            <Icon name="back" size={14} />
            Alfia
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-bg/85 px-4 py-3 backdrop-blur md:px-8">
          <Link href="/research" aria-label="AQR overview" className="md:hidden">
            <Mark />
          </Link>
          <GlobalSearch items={search} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Link href={signedIn ? "/" : "/login"} className="hidden rounded-lg border border-border px-3 py-2 text-xs font-medium text-text hover:border-primary md:block">
              {signedIn ? "Back to Alfia" : "Sign in"}
            </Link>
            {!signedIn && (
              <Link href="/registro" className="hidden rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-bg hover:opacity-90 sm:block">
                Create free account
              </Link>
            )}
            <div className="md:hidden">
              <PublicMenu signedIn={signedIn} />
            </div>
          </div>
        </header>
        <main id="aqr-main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-28 md:px-8 md:py-8">
          {children}
        </main>
        <footer className="mx-auto w-full max-w-7xl px-4 pb-24 text-xs leading-relaxed text-text-muted md:px-8 md:pb-8">
          Research record, not investment advice. Backtests are historical simulations; past results do not guarantee future ones.
        </footer>
      </div>

      <nav aria-label="AQR sections" className="fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {SECTIONS.map((s) => {
          const on = isActive(path, s.href);
          return (
            <Link
              key={s.href}
              href={s.href}
              aria-current={on ? "page" : undefined}
              ref={on ? scrollToActive : undefined}
              className={`flex w-[4.5rem] shrink-0 flex-col items-center gap-1 py-2 text-[10px] ${on ? "text-text" : "text-text-muted"}`}
            >
              <Icon name={s.icon} className={on ? "text-primary" : ""} />
              <span className="max-w-full truncate">{s.short}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function Mark() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#151e30" stroke="#8275ff" strokeOpacity="0.6" />
      <ellipse cx="16" cy="16" rx="10" ry="4.5" fill="none" stroke="#8275ff" strokeWidth="1.4" transform="rotate(-32 16 16)" />
      <ellipse cx="16" cy="16" rx="10" ry="4.5" fill="none" stroke="#39c6f0" strokeWidth="1.4" transform="rotate(32 16 16)" />
      <circle cx="16" cy="16" r="2.4" fill="#f3f5fa" />
    </svg>
  );
}
