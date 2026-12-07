import { PaginaModulo } from '@/components/ui/cabecera-modulo';
import { Skeleton, SkeletonCard, SkeletonPage } from '@/components/ui/skeleton';

// El formulario que más se abre a diario (profesorado, iPad) y hace 3 consultas antes de
// pintar. No cuelga del layout de /gestion: la cabecera la pone él mismo, así que el
// esqueleto también, con la nota de cabecera y cada sección en su caja (título + pastillas
// de 48 px), como el formulario real: sin las cajas, todo bajaba al llegar.
export default function Loading() {
  // nº de pastillas por sección, como el form real: alumno, fecha, dónde, cuándo, presentes, conducta
  const secciones = [3, 4, 4, 7, 7, 17];
  return (
    <PaginaModulo modulo="abc" ancho="estrecho">
      <SkeletonPage label="Cargando el registro ABC">
        <div className="space-y-8">
          <SkeletonCard className="flex items-start gap-3">
            <Skeleton className="size-11 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2 pt-0.5">
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </SkeletonCard>
          {secciones.map((chips, i) => (
            <SkeletonCard key={i} className="space-y-3 sm:p-5">
              <div className="flex h-6 items-center gap-2">
                <Skeleton className="size-6 rounded-full" />
                <Skeleton className="h-4 w-40" />
              </div>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: chips }).map((_, j) => (
                  <Skeleton key={j} className="h-12 w-28 rounded-full" />
                ))}
              </div>
            </SkeletonCard>
          ))}
        </div>
      </SkeletonPage>
    </PaginaModulo>
  );
}
