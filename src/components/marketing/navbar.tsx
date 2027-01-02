import Link from "next/link";
import { LogoLockup } from "@/components/brand/logo-lockup";
import { Button } from "@/components/ui/button";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { getServerT } from "@/i18n/server";
import { MAIN_LINKS } from "@/components/dashboard/nav-links";
import { PublicMenu } from "@/components/marketing/public-menu";

export async function Navbar() {
  const t = await getServerT();
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-bg/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
        <Link href="/">
          <LogoLockup />
        </Link>
        <nav className="hidden items-center gap-7 lg:flex">
          {MAIN_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="whitespace-nowrap text-sm text-text-muted hover:text-text">
              {t(link.key)}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-3 lg:flex">
            <LanguageSwitcher />
            <Link href="/login" className="whitespace-nowrap text-sm text-text-muted hover:text-text">
              {t("nav.iniciarSesion")}
            </Link>
          </div>
          <Link href="/registro">
            <Button className="whitespace-nowrap max-sm:px-3 max-sm:py-2 max-sm:text-xs">{t("nav.crearCuentaGratis")}</Button>
          </Link>
          <PublicMenu />
        </div>
      </div>
    </header>
  );
}
