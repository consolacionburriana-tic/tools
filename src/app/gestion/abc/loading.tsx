import { Skeleton, SkeletonCard, SkeletonKpis, SkeletonPage } from '@/components/ui/skeleton';

// El layout del ABC ya pinta cabecera y <main>: aquí solo va el contenido, con la forma del
// panel (los dos filtros, las cifras y «Últimos registros» en una sola tarjeta). Sin las filas
// de filtros, al llegar el panel todo bajaba de golpe unos 100 px.
export default function Loading() {
  return (
    <SkeletonPage label="Cargando el panel del Registro ABC…">
      <div className="space-y-6">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-24 rounded-full" />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-24 rounded-full" />
            ))}
          </div>
        </div>
        <SkeletonKpis />
        <div className="space-y-3">
          <div className="flex h-10 items-center justify-between">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-10 w-24 rounded-xl" />
          </div>
          <SkeletonCard className="divide-y divide-zinc-100 p-0 dark:divide-zinc-800">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex min-h-14 items-center gap-4 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="mt-2 h-3 w-1/4" />
                </div>
                <Skeleton className="h-3 w-10" />
              </div>
            ))}
          </SkeletonCard>
        </div>
      </div>
    </SkeletonPage>
  );
}
