import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/dashboard/app-shell";
import { PublicPreviewShell } from "@/components/marketing/public-preview-shell";
import { DashboardContent } from "@/components/dashboard/dashboard-content";

/**
 * El home de Alfia ES el pulso de mercado -- sin cuenta se ve dentro del
 * shell público (banner de registro en vez de sidebar); con cuenta, el
 * shell normal de la app. Mismo contenido real en ambos casos (ver
 * PublicPreviewLayout para el mismo patrón en screener/activos).
 */
export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PublicPreviewShell>
        <DashboardContent />
      </PublicPreviewShell>
    );
  }

  return (
    <AppShell email={user.email ?? ""}>
      <DashboardContent />
    </AppShell>
  );
}
