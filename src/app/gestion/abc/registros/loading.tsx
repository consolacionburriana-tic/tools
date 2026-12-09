import { Skeleton, SkeletonPage } from '@/components/ui/skeleton';
import { EsqueletoInforme } from '@/components/registro-abc/esqueleto-informe';

// Registros: las dos vistas, los periodos con el botón de alumnos y el informe, con la misma
// forma que pinta la página mientras llegan los datos.
export default function Loading() {
  return (
    <SkeletonPage label="Cargando los registros del ABC">
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-40 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-full" />
          ))}
          <Skeleton className="h-10 w-44 rounded-xl" />
        </div>
        <EsqueletoInforme />
      </div>
    </SkeletonPage>
  );
}
