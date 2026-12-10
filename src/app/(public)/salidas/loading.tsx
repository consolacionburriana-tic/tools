import { Skeleton, SkeletonPage } from '@/components/ui/skeleton';

// /salidas es force-dynamic: mismo motivo que /licencias, y aquí además suele
// llegarse desde el magic link del correo (?t=…), a menudo con datos móviles.
// Mide lo mismo que PaginaFamilias (caja del logo p-5 + 210×105, y 250×125 desde sm; título
// text-xl) y que el primer paso (título, texto, campo de 48 px, línea de estado y el enlace
// «¿No te encuentra?»), para que al llegar no salte nada.
export default function Loading() {
  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950">
      <main className="mx-auto w-full max-w-xl px-4 pt-8 pb-16">
        <div className="mb-6 flex flex-col items-center text-center">
          <Skeleton className="h-[145px] w-[250px] rounded-2xl sm:h-[165px] sm:w-[290px]" />
          <Skeleton className="mt-5 h-7 w-44" />
          <Skeleton className="mt-1 h-5 w-56" />
        </div>
        <SkeletonPage label="Cargando salidas y pagos…">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <Skeleton className="h-7 w-64 max-w-full" />
            <Skeleton className="mt-2 h-5 w-full" />
            <Skeleton className="mt-1 h-5 w-2/3" />
            <Skeleton className="mt-5 h-5 w-72 max-w-full" />
            <Skeleton className="mt-2 h-12 w-full rounded-xl" />
            <div className="mt-3 h-5" />
            <Skeleton className="h-10 w-72 max-w-full rounded-xl" />
          </div>
        </SkeletonPage>
      </main>
    </div>
  );
}
