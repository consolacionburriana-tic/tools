'use client';

// Cómo tiene el iPad un alumno, en pequeño: para resolverlo desde otro módulo sin salir
// (lo estrena el paso «iPad» de Nouvinguts). Lo fino —qué iPad del cole, de qué hermano,
// la firma— se hace en Dispositivos 1:1, y para eso está el enlace.
import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { academicYearActual } from '@/lib/constants';
import { cursosDeCompra, esModalidad, llevaCompra, MODALIDAD_LABEL, MODALIDADES, type Modalidad } from '@/lib/dispositivos';
import { pedir } from './comun';
import { Segmentado } from '@/components/ui/segmentado';
import { Button } from '@/components/ui/button';
import { Selector } from '@/components/ui/selector';

export interface DispositivoActual {
  modalidad: string;
  texto: string;
  cursoCompra: string | null;
  aCasa: boolean | null;
}

export function SelectorRapido({
  eduStudentId,
  actual,
  onGuardado,
}: {
  eduStudentId: string;
  actual: DispositivoActual | null;
  onGuardado: () => void | Promise<void>;
}) {
  const cursoActual = academicYearActual();
  const [modalidad, setModalidad] = useState<Modalidad | null>(actual && esModalidad(actual.modalidad) ? actual.modalidad : null);
  const [curso, setCurso] = useState(actual?.cursoCompra ?? (actual ? '' : cursoActual));
  const [aCasa, setACasa] = useState(Boolean(actual?.aCasa));
  const [ocupado, setOcupado] = useState(false);

  async function guardar() {
    if (!modalidad) return;
    setOcupado(true);
    try {
      await pedir('/api/dispositivos/alumnos', 'POST', {
        eduStudentId,
        modalidad,
        cursoCompra: llevaCompra(modalidad) ? curso || null : null,
        aCasa: modalidad === 'prestado' ? aCasa : null,
      });
      haptic.success();
      toast.success('Guardado en Dispositivos 1:1');
      await onGuardado();
    } catch (error) {
      haptic.warning();
      toast.error(error instanceof Error ? error.message : 'No se ha podido guardar');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-3">
      <Segmentado
        etiqueta="Cómo tiene el iPad"
        lleno
        valor={modalidad}
        onChange={setModalidad}
        opciones={MODALIDADES.map((m) => ({ valor: m, etiqueta: MODALIDAD_LABEL[m] }))}
      />
      {modalidad && llevaCompra(modalidad) && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-700 dark:text-zinc-300">Curso de compra{modalidad === 'hermano' ? ' (el del hermano)' : ''}</span>
          <Selector value={curso} onChange={(e) => setCurso(e.target.value)} className="w-auto">
            <option value="">No se sabe</option>
            {cursosDeCompra(cursoActual, 8).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Selector>
        </label>
      )}
      {modalidad === 'prestado' && (
        <Segmentado
          etiqueta="Dónde está el iPad"
          valor={aCasa ? 'casa' : 'cole'}
          onChange={(v) => setACasa(v === 'casa')}
          opciones={[
            { valor: 'casa', etiqueta: 'Se lo lleva a casa' },
            { valor: 'cole', etiqueta: 'Se queda en el cole' },
          ]}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={!modalidad} cargando={ocupado} onClick={() => void guardar()}>
          {actual ? 'Cambiar' : 'Guardar'}
        </Button>
        <Link
          href={`/gestion/dispositivos?vista=alumnado&alumno=${eduStudentId}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline dark:text-blue-300"
        >
          {modalidad === 'prestado' || modalidad === 'hermano' ? 'Qué iPad y el resto, en Dispositivos 1:1' : 'Abrir en Dispositivos 1:1'}
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
