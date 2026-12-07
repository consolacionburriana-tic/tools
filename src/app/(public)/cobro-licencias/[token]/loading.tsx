import { Skeleton, SkeletonCard, SkeletonPage, SkeletonRows } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <main className="mx-auto w-full max-w-4xl px-4 pt-6 pb-16">
        {/* Como la cabecera de la página: placa de 164×90 y, si el título no cabe al lado (el
            teléfono), debajo. */}
        <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Skeleton className="h-[90px] w-[164px] shrink-0 rounded-2xl" />
          <div className="w-72 max-w-full">
            <Skeleton className="h-7 w-72 max-w-full sm:h-8" />
            <Skeleton className="mt-0.5 h-5 w-56 max-w-full" />
          </div>
        </div>
        <SkeletonPage label="Cargando el informe de cobro…">
          {/* Las tres cifras como en la página: el importe, a lo ancho en el teléfono. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-hidden>
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} className={i === 2 ? 'col-span-2 sm:col-span-1' : undefined}>
                <Skeleton className="h-4 w-20" />
                <Skeleton className="mt-2 h-7 w-14" />
              </SkeletonCard>
            ))}
          </div>
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <SkeletonRows n={6} />
          </div>
        </SkeletonPage>
      </main>
    </div>
  );
}
