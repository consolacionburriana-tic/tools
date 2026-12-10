import { Skeleton, SkeletonPage } from "@/components/ui/skeleton";

// El panel abre con el resumen y el selector de clases agrupado por etapa: el esqueleto
// imita esas filas de pastillas para que no dé un salto al llegar los datos.
export default function Loading() {
  return (
    <SkeletonPage label="Cargando el banco de libros">
      <div className="space-y-4">
        {/* La tarjeta plegada del resumen: 48 px de cabecera + el borde. */}
        <Skeleton className="h-[3.125rem] w-full rounded-2xl" />
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, etapa) => (
            <div key={etapa}>
              <Skeleton className="mb-1.5 h-4 w-24" />
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: etapa === 0 ? 8 : 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-24 rounded-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
        <Skeleton className="h-32 w-full rounded-2xl" />
      </div>
    </SkeletonPage>
  );
}
