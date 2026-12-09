import { Skeleton, SkeletonPage, SkeletonTabla } from '@/components/ui/skeleton';

// Clases de cada aula: volver, el título con el curso y la tabla (sin cifras arriba).
export default function Loading() {
  return (
    <SkeletonPage label="Cargando las clases de cada aula">
      <div className="space-y-5">
        <div className="space-y-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-4 w-full max-w-lg" />
        </div>
        <SkeletonTabla n={12} columnas={4} />
      </div>
    </SkeletonPage>
  );
}
