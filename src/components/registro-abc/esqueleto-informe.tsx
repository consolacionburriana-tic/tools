import { Skeleton, SkeletonCard, SkeletonKpis } from '@/components/ui/skeleton';

/**
 * Lo que se ve mientras llega el informe agregado, con su forma de verdad: las cuatro cifras,
 * la tendencia y el mapa día × franja, a lo ancho. Lo usan el `loading.tsx` de Registros, la
 * carga del trozo de recharts (`dynamic`) y el propio informe mientras llegan los datos, para
 * que la pantalla no cambie de forma tres veces antes de pintarse.
 */
export function EsqueletoInforme() {
  return (
    <div className="space-y-4" aria-hidden>
      <SkeletonKpis />
      <SkeletonCard className="p-0">
        <div className="border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <Skeleton className="h-5 w-28" />
        </div>
        <div className="p-4">
          <Skeleton className="h-[180px] w-full rounded-xl" />
        </div>
      </SkeletonCard>
      <SkeletonCard className="p-0">
        <div className="border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <Skeleton className="h-5 w-52" />
        </div>
        <div className="p-4">
          <Skeleton className="h-56 w-full rounded-xl" />
        </div>
      </SkeletonCard>
    </div>
  );
}
