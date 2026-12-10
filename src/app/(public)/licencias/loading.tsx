import { Skeleton, SkeletonPage } from '@/components/ui/skeleton';

// /licencias es force-dynamic (lee la campaña activa): sin esto, la familia toca
// el enlace y se queda mirando una pantalla en blanco mientras responde el servidor.
// Mismas medidas que `PaginaFamilias`: la placa del logo con su p-5 (210 px de logo en el
// teléfono, 250 desde `sm`), el título a text-xl y el curso debajo, para que al llegar la
// página no baje todo de golpe.
export default function Loading() {
  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950">
      <main className="mx-auto w-full max-w-xl px-4 pt-8 pb-16">
        <div className="mb-6 flex flex-col items-center text-center">
          <Skeleton className="h-[145px] w-[250px] rounded-2xl sm:h-[165px] sm:w-[290px]" />
          <Skeleton className="mt-5 h-7 w-64" />
          <Skeleton className="mt-1 h-5 w-32" />
        </div>
        <SkeletonPage label="Cargando la solicitud de licencias…">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-3/4" />
            <Skeleton className="mt-3 h-10 w-full rounded-xl" />
            <Skeleton className="mt-6 h-4 w-72 max-w-full" />
            <Skeleton className="mt-3 h-12 w-full rounded-xl" />
            <Skeleton className="mt-3 h-3 w-full max-w-md" />
          </div>
        </SkeletonPage>
      </main>
    </div>
  );
}
