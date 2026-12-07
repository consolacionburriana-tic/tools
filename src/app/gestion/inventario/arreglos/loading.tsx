import { Skeleton, SkeletonPage, SkeletonRows } from '@/components/ui/skeleton';

// Arreglos no abre con cifras: los segmentados, los filtros y la lista por grupos.
export default function Loading() {
  return (
    <SkeletonPage label="Cargando los arreglos">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-11 w-56 rounded-xl" />
          <Skeleton className="h-11 w-60 rounded-xl" />
          <Skeleton className="ml-auto h-10 w-40 rounded-xl" />
        </div>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10 w-28 rounded-full" />
          ))}
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <SkeletonRows n={6} />
        </div>
      </div>
    </SkeletonPage>
  );
}
