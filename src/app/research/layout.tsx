import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AqrShell } from "@/components/aqr/shell";
import type { SearchItem } from "@/components/aqr/search";
import { getLab } from "@/lib/aqr/ui/data";
import { detailHref } from "@/components/aqr/ui";
import { STATUS_LABEL } from "@/lib/aqr/ui/model";
import { getAqrPapers } from "@/lib/aqr/papers";

export const metadata: Metadata = {
  title: "Autonomous Quantum Research — Alfia",
  description: "A quantitative research lab that states hypotheses, backtests them and publishes what holds up and what does not.",
};

// Everything here reads the live research database.
export const dynamic = "force-dynamic";

export default async function ResearchLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    lab,
  ] = await Promise.all([supabase.auth.getUser(), getLab()]);

  const search: SearchItem[] = [
    ...(lab?.research ?? []).map((r) => ({
      href: detailHref(r.code),
      code: r.code,
      title: r.name,
      kind: STATUS_LABEL[r.status],
    })),
    ...getAqrPapers().map((p) => ({ href: `/research/papers/${p.slug}`, code: "Paper", title: p.titulo, kind: "Paper" })),
  ];

  return (
    <AqrShell search={search} signedIn={Boolean(user)}>
      {children}
    </AqrShell>
  );
}
