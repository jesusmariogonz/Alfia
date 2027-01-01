import Link from "next/link";
import { Navbar } from "@/components/marketing/navbar";
import { Footer } from "@/components/marketing/footer";
import { Button } from "@/components/ui/button";
import { getServerT } from "@/i18n/server";

/**
 * Shell para páginas que un visitante sin cuenta puede ver de verdad
 * (screener, ficha de activo) — el gancho de "esto es real, no una
 * promesa" antes de pedir registro. Mismo look de marca que la landing,
 * con un banner fijo invitando a crear cuenta.
 */
export async function PublicPreviewShell({ children }: { children: React.ReactNode }) {
  const t = await getServerT();
  return (
    <>
      <Navbar />
      <div className="border-b border-gold/30 bg-gold/10 px-6 py-3 text-center text-sm text-text">
        {t("preview.viendoSinCuenta")}{" "}
        <Link href="/registro" className="font-medium text-gold hover:underline">
          {t("preview.registrateGratis")}
        </Link>{" "}
        {t("preview.paraGuardar")}
      </div>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
      <div className="mx-auto w-full max-w-6xl px-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <p className="text-sm text-text-muted">{t("preview.creaCuentaTexto")}</p>
          <Link href="/registro">
            <Button>{t("preview.crearCuentaGratis")}</Button>
          </Link>
        </div>
      </div>
      <Footer />
    </>
  );
}
