import { createClient } from "@/lib/supabase/server";
import { PulseBoard } from "@/components/pulse/board";
import { getBoardData } from "@/lib/pulse/data";
import { UNIVERSE } from "@/lib/market-data/universe";
import { isFreePlan } from "@/lib/plan";
import type { Profile } from "@/types/database";

/**
 * The home page: market pulse, with or without an account. The server gathers
 * the data once and the board draws it.
 */
export async function DashboardContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let plan: Profile["plan"] = "free";
  if (user) {
    const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
    plan = data?.plan ?? "free";
  }

  const data = await getBoardData({ newsLimit: isFreePlan(plan) ? 1 : 30 });

  return <PulseBoard data={data} symbols={UNIVERSE.map(({ symbol, name }) => ({ symbol, name }))} publicShell={!user} />;
}
