import { getLab } from "@/lib/aqr/ui/data";
import { slim } from "@/lib/aqr/ui/model";
import { EmptyState, ErrorState, PageHeader, SimulatedTag } from "@/components/aqr/ui";
import { StrategyCatalog } from "@/components/aqr/strategy-catalog";

export default async function StrategiesPage() {
  const lab = await getLab();
  if (!lab) return <ErrorState />;
  const strategies = lab.research.filter((r) => r.metrics).map(slim);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Strategies"
        intro="Every rule that has been measured on historical data, whether it held up or not. Rejected ones stay listed: knowing what does not work is part of the record."
        actions={<SimulatedTag />}
      />
      {strategies.length ? (
        <StrategyCatalog items={strategies} />
      ) : (
        <EmptyState title="No strategy has been backtested yet">Hypotheses appear here once the engine measures them.</EmptyState>
      )}
    </div>
  );
}
