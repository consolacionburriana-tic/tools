import { Skeleton, SkeletonCard, SkeletonPage } from '@/components/ui/skeleton';

// Alumnado: la frase con el botón de añadir y la lista en una tarjeta, cada alumno con su
// estrella, sus siglas, el interruptor y la línea de avisos debajo (la altura de verdad).
export default function Loading() {
  return (
    <SkeletonPage label="Cargando el alumnado del ABC">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-4 w-80 max-w-full" />
          <Skeleton className="h-11 w-40 rounded-xl" />
        </div>
        <SkeletonCard className="divide-y divide-zinc-100 p-0 dark:divide-zinc-800">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="px-4 py-3">
              <div className="flex items-center gap-3">
                <Skeleton className="size-11 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-4 w-14" />
                  <Skeleton className="mt-1.5 h-3 w-20" />
                </div>
                <Skeleton className="h-7 w-12 rounded-full" />
              </div>
              <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <Skeleton className="h-10 w-56 rounded-xl" />
              </div>
            </div>
          ))}
        </SkeletonCard>
      </div>
    </SkeletonPage>
  );
}
