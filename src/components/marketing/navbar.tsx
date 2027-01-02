import Link from "next/link";
import { LogoLockup } from "@/components/brand/logo-lockup";
import { Button } from "@/components/ui/button";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { getServerT } from "@/i18n/server";

export async function Navbar() {
  const t = await getServerT();
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-bg/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
        <Link href="/">
          <LogoLockup />
        </Link>
        <nav className="hidden items-center gap-8 md:flex">
          <Link href="/screener" className="text-sm text-text-muted hover:text-text">
            {t("nav.screener")}
          </Link>
          <Link href="/chart-scan" className="text-sm text-text-muted hover:text-text">
            {t("nav.chartScan")}
          </Link>
          <Link href="/creditos" className="text-sm text-text-muted hover:text-text">
            {t("nav.precios")}
          </Link>
          <Link href="/aprende" className="text-sm text-text-muted hover:text-text">
            {t("nav.aprende")}
          </Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageSwitcher />
          <Link href="/login" className="whitespace-nowrap text-sm text-text-muted hover:text-text">
            {t("nav.iniciarSesion")}
          </Link>
          <Link href="/registro">
            <Button className="whitespace-nowrap max-sm:px-3 max-sm:py-2 max-sm:text-xs">{t("nav.crearCuentaGratis")}</Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
