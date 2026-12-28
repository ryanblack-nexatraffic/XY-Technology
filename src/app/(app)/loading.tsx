import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading">
      <Skeleton className="mb-2 h-8 w-52" /><Skeleton className="mb-6 h-4 w-72 max-w-full" />
      <Skeleton className="mb-5 h-24 w-full !rounded-card" />
      <div className="rounded-card border border-line bg-surface p-5"><Skeleton className="mb-5 h-10 w-64 max-w-full" />{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="mb-3 h-9 w-full" />)}</div>
    </div>
  );
}
