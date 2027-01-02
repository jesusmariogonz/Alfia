import Link from "next/link";
import { LogoLockup } from "@/components/brand/logo-lockup";
import { NewsletterForm } from "@/components/marketing/newsletter-form";
import { getServerT } from "@/i18n/server";

export async function Footer() {
  const t = await getServerT();
  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col gap-4">
            <LogoLockup size={22} />
            <p className="max-w-xl text-xs leading-relaxed text-text-muted">
              {t("footer.disclaimer")}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-text">{t("footer.resumenSemanal")}</p>
            <NewsletterForm />
          </div>
        </div>
        <nav className="mt-8 flex flex-wrap gap-x-5 gap-y-2">
          {[["/screener", "nav.screener"], ["/creditos", "nav.precios"], ["/aprende", "nav.aprende"]].map(([href, key]) => (
            <Link key={href} href={href} className="text-xs text-text-muted hover:text-text">
              {t(key)}
            </Link>
          ))}
        </nav>
        <p className="mt-4 text-xs text-text-muted">
          © {new Date().getFullYear()} Alfia. {t("footer.derechos")}
        </p>
      </div>
    </footer>
  );
}
