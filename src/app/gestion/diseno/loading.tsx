import { Skeleton, SkeletonCard, SkeletonPage, SkeletonRows } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <SkeletonPage label="Cargando las piezas">
      <div className="space-y-6">
        <SkeletonCard className="h-24" />
        {/* La fila de botones con el nombre de cada pieza */}
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 18 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-xl" />
          ))}
        </div>
        <SkeletonRows n={4} />
      </div>
    </SkeletonPage>
  );
}
