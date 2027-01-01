import { getEvidence, byEvidence } from "@/lib/aqr/ui/evidence";
import { Candidate } from "@/components/aqr/evidence-ui";
import { slim } from "@/lib/aqr/ui/model";
import { ActionLink, EmptyState, ErrorState, PageHeader, SectionTitle, SimulatedTag } from "@/components/aqr/ui";
import { StrategyCatalog } from "@/components/aqr/strategy-catalog";

export default async function StrategiesPage() {
  const data = await getEvidence();
  if (!data) return <ErrorState />;
  const strategies = data.lab.research.filter((r) => r.metrics).map(slim);
  const vault = data.items.filter((i) => i.tier >= 2).sort(byEvidence);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Strategy Vault"
        intro="Every rule that has been measured on historical data, whether it held up or not. Rejected ones stay listed: knowing what does not work is part of the record."
        actions={
          <>
            <SimulatedTag />
            <ActionLink href="/research/performance">Compare strategies</ActionLink>
          </>
        }
      />
      <section>
        <SectionTitle hint="Statistically defensible or better. None of these is an instruction to trade.">In the vault ({vault.length})</SectionTitle>
        {vault.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {vault.map((i) => (
              <Candidate key={i.code} item={i} />
            ))}
          </div>
        ) : (
          <EmptyState title="Nothing has enough evidence yet" />
        )}
      </section>
      <SectionTitle>Everything measured</SectionTitle>
      {strategies.length ? (
        <StrategyCatalog items={strategies} />
      ) : (
        <EmptyState title="No strategy has been backtested yet">Hypotheses appear here once the engine measures them.</EmptyState>
      )}
    </div>
  );
}
