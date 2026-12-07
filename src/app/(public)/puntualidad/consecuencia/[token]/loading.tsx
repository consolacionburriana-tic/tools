import Image from 'next/image';
import { Skeleton, SkeletonCard, SkeletonPage } from '@/components/ui/skeleton';

// El enlace del correo no lleva la cabecera de los módulos: sin este esqueleto heredaba el del
// formulario de /puntualidad (otra cabecera y otros pasos) y la pantalla cambiaba entera al
// llegar. Este tiene su forma: el alumno con sus retrasos, el día y el seguimiento.
export default function Loading() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="container mx-auto flex h-14 max-w-xl items-center gap-2.5 px-4">
          <Image src="/logobur.png" alt="" width={24} height={24} className="rounded" />
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Puntualidad</span>
        </div>
      </header>
      <main className="container mx-auto max-w-xl px-4 py-6">
        <SkeletonPage label="Cargando la consecuencia">
          <div className="space-y-6">
            <SkeletonCard className="p-5">
              <Skeleton className="h-6 w-56" />
              <Skeleton className="mt-2 h-4 w-full max-w-sm" />
              <Skeleton className="mt-4 h-28 w-full rounded-xl" />
            </SkeletonCard>
            <SkeletonCard className="space-y-3 p-5">
              <Skeleton className="h-5 w-52" />
              <div className="flex flex-wrap gap-2">
                <Skeleton className="h-10 w-16 rounded-full" />
                <Skeleton className="h-10 w-24 rounded-full" />
                <Skeleton className="h-10 w-20 rounded-full" />
                <Skeleton className="h-11 w-36 rounded-xl" />
              </div>
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </SkeletonCard>
            <div className="space-y-2.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          </div>
        </SkeletonPage>
      </main>
    </div>
  );
}
