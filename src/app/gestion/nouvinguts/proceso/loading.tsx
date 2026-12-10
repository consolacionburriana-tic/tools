import { Skeleton, SkeletonCard, SkeletonPage } from '@/components/ui/skeleton';

// La forma del proceso: volver, la explicación, la lista de pasos y la columna de ajustes.
export default function Loading() {
  return (
    <SkeletonPage label="Cargando el proceso">
      <div className="space-y-5">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-full max-w-2xl" />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <SkeletonCard className="space-y-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full rounded-xl" />
            ))}
          </SkeletonCard>
          <div className="space-y-4">
            <SkeletonCard className="h-40" />
            <SkeletonCard className="h-24" />
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
