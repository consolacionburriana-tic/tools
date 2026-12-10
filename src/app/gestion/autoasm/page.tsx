export const dynamic = 'force-dynamic';

import { EstudioAsm, type EstadoApi } from '@/components/autoasm/estudio';
import { getEstadoAutoasm } from '@/lib/autoasm-entregas';

export const metadata = { title: 'AUTOASM · Apple School Manager' };

// El estudio entero vive en el cliente (ver `proyecto-store.ts`): esta página solo pone
// el módulo detrás del login del layout y lo monta. El aviso de «en qué punto está el
// curso» sí se calcula aquí: pedido desde el cliente, aparecía arriba un segundo después y
// empujaba la pantalla entera hacia abajo.
export default async function AutoAsmPage() {
  const estado: EstadoApi | null = await getEstadoAutoasm()
    .then((e) => ({
      ultimaSubida: e.ultimaSubida
        ? { createdAt: e.ultimaSubida.createdAt.toISOString(), modo: e.ultimaSubida.modo, desdeCurso: e.ultimaSubida.desdeCurso }
        : null,
      ultimaEntrega: e.ultimaEntrega ? { createdAt: e.ultimaEntrega.createdAt.toISOString(), modo: e.ultimaEntrega.modo } : null,
      alumnosSinPasar: e.alumnosSinPasar,
      esTemporada: e.esTemporada,
    }))
    .catch((error) => {
      console.error('AUTOASM: error leyendo el estado:', error);
      return null;
    });
  return (
    <>
      <h1 className="sr-only">AUTOASM: los ficheros de Apple School Manager</h1>
      <EstudioAsm estadoInicial={estado} />
    </>
  );
}
