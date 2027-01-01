import { getServerLocale } from "@/i18n/server";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ confirmacion?: string }>;
}) {
  const { confirmacion } = await searchParams;
  const en = (await getServerLocale()) === "en";
  const l = (es: string, ingles: string) => (en ? ingles : es);

  return (
    <AuthShell
      title={l("Inicia sesión", "Sign in")}
      subtitle={l("Entra a tu cuenta para ver tu dashboard y tus créditos.", "Sign in to see your dashboard and credits.")}
    >
      {confirmacion === "invalida" && (
        <p className="mb-4 rounded-lg border border-gold/30 bg-gold/10 px-3.5 py-2.5 text-sm text-gold">
          {l("Ese enlace de confirmación ya no es válido — puede que ya lo hayas usado antes. Si es así, tu cuenta ya está confirmada: inicia sesión abajo con tu correo y contraseña.", "That confirmation link is no longer valid — you may have already used it. If so, your account is confirmed: sign in below.")}
        </p>
      )}
      <AuthForm mode="login" />
    </AuthShell>
  );
}
