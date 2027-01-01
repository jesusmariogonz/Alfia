"use client";

export default function Error({ retry }: { error: Error; retry: () => void }) {
  return (
    <div role="alert" className="panel p-6">
      <h1 className="font-display text-lg font-semibold text-text">Something went wrong on this page</h1>
      <p className="mt-2 text-sm text-text-muted">No research data was changed.</p>
      <button type="button" onClick={() => retry()} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-bg">
        Try again
      </button>
    </div>
  );
}
