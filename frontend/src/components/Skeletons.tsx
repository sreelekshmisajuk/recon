export function CardsRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col gap-3 rounded-[12px] border border-[#23304A] bg-[#141E30] px-5 py-4"
        >
          <div className="skeleton-shimmer h-3.5 w-24 rounded" />
          <div className="skeleton-shimmer h-8 w-14 rounded" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30]">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-4 border-b border-[#1E293B] px-5 py-4 last:border-b-0"
        >
          <div className="flex flex-1 flex-col gap-2">
            <div className="skeleton-shimmer h-4 w-2/3 rounded" />
            <div className="skeleton-shimmer h-3 w-1/3 rounded" />
          </div>
          <div className="skeleton-shimmer h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}
