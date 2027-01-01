export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-6">
      <div className="h-8 w-56 animate-pulse rounded-md bg-surface-2" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="panel h-24 animate-pulse" />
        ))}
      </div>
      <div className="panel h-64 animate-pulse" />
    </div>
  );
}
