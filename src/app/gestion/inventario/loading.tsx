import { Skeleton, SkeletonCard, SkeletonKpis, SkeletonPage } from '@/components/ui/skeleton';

// Con la forma de la portada (cifras, buscador y filtros, botones y las tarjetas de cada aula por
// planta), para que al llegar no salte de una tabla a una rejilla.
export default function Loading() {
  return (
    <SkeletonPage label="Cargando el inventario">
      <div className="space-y-5">
        <SkeletonKpis />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-11 w-full rounded-xl sm:w-80" />
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-28 rounded-full" />
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-36 rounded-xl" />
          ))}
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} className="flex gap-3 p-3.5">
                <Skeleton className="size-12 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
              </SkeletonCard>
            ))}
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
