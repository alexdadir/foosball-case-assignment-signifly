export function TournamentSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading tournament" className="container-site pt-16">
      <div className="h-4 w-40 animate-pulse rounded-xs bg-surface" />
      <div className="mt-6 h-16 w-2/3 animate-pulse rounded-xs bg-surface" />
      <div className="mt-6 h-4 w-80 animate-pulse rounded-xs bg-surface" />
      <div className="grid-site mt-16">
        <div className="col-span-12 space-y-3 lg:col-span-5">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-11 animate-pulse rounded-xs bg-surface" />
          ))}
        </div>
        <div className="col-span-12 hidden h-80 animate-pulse rounded-xs bg-surface lg:col-span-7 lg:block" />
      </div>
    </div>
  );
}
