import { EnviosCargando } from "@/components/licencias/envios-panel";
import { SubpantallaCargando } from "@/components/licencias/subpantalla";
import { SkeletonPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkeletonPage label="Cargando el envío de licencias">
      <SubpantallaCargando ancho="completo">
        <EnviosCargando />
      </SubpantallaCargando>
    </SkeletonPage>
  );
}
