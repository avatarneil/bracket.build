export function GameStatsLoading() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading game stats…</span>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="space-y-1.5" aria-hidden="true">
          <div className="mx-auto h-5 w-24 rounded bg-white/10" />
          <div className="h-1.5 rounded-sm bg-white/10" />
        </div>
      ))}
    </div>
  );
}
