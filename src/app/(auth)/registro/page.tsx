import { getServerLocale } from "@/i18n/server";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";

export default async function RegistroPage() {
  const en = (await getServerLocale()) === "en";
  const l = (es: string, ingles: string) => (en ? ingles : es);
  return (
    <AuthShell
      title={l("Crea tu cuenta", "Create your account")}
      subtitle={l("Empieza gratis con 20 créditos de bienvenida.", "Start free with 20 welcome credits.")}
    >
      <AuthForm mode="registro" />
    </AuthShell>
  );
}
