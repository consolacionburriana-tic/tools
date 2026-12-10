'use client';

// Protección de datos y participación, dentro de la ficha de alumnado.
//
// Por qué está aquí y no en un módulo propio: es la pregunta que se hace justo antes de
// publicar una foto («¿este puede salir?»), y esa pregunta se hace mirando la ficha del
// alumno, no entrando en otra pantalla. Lo que se edita desde aquí (banco de libros y AMPA)
// se sigue gestionando también en su módulo, con el mismo permiso y llamando al mismo
// código: la ficha condensa la información, no se queda con la autoridad.
//
// Los cuatro permisos son TRI-ESTADO: sí · no · no consta. El tercero no es un adorno —
// «no consta» es lo que hay en 639 fichas hasta que secretaría vaya pasando los papeles, y
// pintarlo como «no» haría que nadie publicara una foto en todo el curso.

import { useState } from 'react';
import { Check, Loader2, Minus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Tarjeta } from '@/components/alumnado/ficha-alumno';
import { CAMPOS_PROTECCION, PROTECCION_LABELS, type CampoProteccion, type ProteccionDatos } from '@/lib/alumnado';
import { haptic } from '@/lib/haptics';
import { Button } from '@/components/ui/button';
import { Candado, useCandado } from '@/components/ui/candado';

type Estado = boolean | null;
type Cambio = {
  proteccion?: ProteccionDatos;
  bancoLibros?: boolean;
  ampa?: boolean;
  comedor?: boolean;
  complementarias?: boolean;
};

export function TarjetaProteccion({
  id,
  proteccion,
  bancoLibros,
  ampa,
  comedor,
  complementarias,
  puedeEditar: puedeEditarPermiso,
  puedeParticipacion,
  puedeServicios,
  onCambio,
}: {
  id: string;
  /** `null` = a quien mira no le toca verla (tutor de otra clase). */
  proteccion: ProteccionDatos | null;
  bancoLibros: boolean;
  ampa: boolean;
  comedor: boolean;
  /** `null` = no le toca (ESO): las complementarias solo existen en Infantil y Primaria. */
  complementarias: boolean | null;
  puedeEditar: boolean;
  puedeParticipacion: boolean;
  /** Comedor y complementarias: secretaría, dirección y TIC. */
  puedeServicios: boolean;
  onCambio: (cambio: Cambio) => void;
}) {
  const [guardando, setGuardando] = useState<string | null>(null);
  // La protección de datos entra bloqueada (David, 3-nov-2026): el candado va por delante del permiso.
  const candado = useCandado();
  const puedeEditar = puedeEditarPermiso && candado.abierto;

  if (!proteccion && !puedeParticipacion && !puedeServicios) {
    return (
      <p className="px-1 text-xs text-zinc-500 dark:text-zinc-400">
        La protección de datos (imagen, redes, AMPA y ONG) solo la ven dirección, secretaría, jefatura, orientación y
        el tutor/a de su clase.
      </p>
    );
  }

  async function guardar(campo: string, cuerpo: Record<string, unknown>, ruta: 'proteccion' | 'participacion' | 'servicios') {
    haptic.tap();
    // Solo la protección de datos tiene candado; banco, AMPA y servicios, de momento no.
    if (ruta === 'proteccion') candado.tocar();
    setGuardando(campo);
    try {
      // Comedor y complementarias van por la ruta de la tabla, con un solo alumno.
      const res = await fetch(ruta === 'servicios' ? '/api/alumnado/servicios' : `/api/alumnado/${id}/${ruta}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ruta === 'servicios' ? { eduStudentIds: [id], ...cuerpo } : cuerpo),
      });
      const datos = await res.json();
      if (!res.ok) throw new Error(datos.error ?? 'No se pudo guardar');
      // Se pinta lo que dice la BBDD, no lo que creía la pantalla: son datos que firma
      // alguien, y un optimista que se queda colgado aquí es peor que medio segundo de espera.
      onCambio(
        ruta === 'proteccion'
          ? { proteccion: datos.proteccion as ProteccionDatos }
          : (cuerpo as Cambio),
      );
      haptic.success();
    } catch (error) {
      haptic.warning();
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar');
    } finally {
      setGuardando(null);
    }
  }

  return (
    <Tarjeta
      titulo="Protección de datos"
      accion={
        proteccion && puedeEditarPermiso ? (
          <span className="flex items-center gap-1.5">
            <Candado {...candado} que="editar la protección de datos de este alumno" />
            {puedeEditar && (
              // El atajo del caso normal: la familia autoriza las cuatro cosas, y lo raro es el
              // «no». Para una clase entera está la tabla de la pestaña de al lado.
              <Button
                type="button"
                size="sm"
                cargando={guardando === 'todo'}
                onClick={() => guardar('todo', { imagen: true, redes: true, ampa: true, ong: true }, 'proteccion')}
              >
                <Check aria-hidden />
                Todo sí
              </Button>
            )}
          </span>
        ) : undefined
      }
    >
      {proteccion ? (
        <>
          <div className="space-y-1">
            {CAMPOS_PROTECCION.map((campo) => (
              <Fila
                key={campo}
                campo={campo}
                valor={proteccion[campo]}
                editable={puedeEditar}
                guardando={guardando === campo}
                onElegir={(valor) => guardar(campo, { [campo]: valor }, 'proteccion')}
              />
            ))}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
            <div className="min-w-0 flex-1">
              <Interruptor
                etiqueta="Desestima el correo del alumno"
                ayuda="La familia no quiere cuenta de correo del colegio para él"
                puesto={proteccion.desestimaCorreo}
                peligro
                editable={puedeEditar}
                guardando={guardando === 'desestimaCorreo'}
                onCambiar={(v) => guardar('desestimaCorreo', { desestimaCorreo: v }, 'proteccion')}
              />
              {proteccion.notas && <p className="mt-1 text-xs italic text-zinc-500">{proteccion.notas}</p>}
            </div>
          </div>
          {proteccion.actualizadoAt && (
            <p className="mt-1 text-right text-xs text-zinc-500 dark:text-zinc-400">
              Última vez: {new Date(proteccion.actualizadoAt).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })}
              {proteccion.actualizadoPor && ` · ${proteccion.actualizadoPor.split('@')[0]}`}
            </p>
          )}
          {!puedeEditarPermiso && (
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              Para cambiar algo de aquí, secretaría (o dirección/TIC): son los papeles que guardan ellos.
            </p>
          )}
        </>
      ) : (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          La protección de datos de este alumno no te toca: se ve la de tu etapa.
        </p>
      )}

      {puedeParticipacion && (
        <div className="mt-2.5 space-y-1 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Participación</p>
          <Interruptor
            etiqueta="Banco de libros"
            ayuda="Se gestiona también en el panel del banco"
            puesto={bancoLibros}
            editable
            guardando={guardando === 'bancoLibros'}
            onCambiar={(v) => guardar('bancoLibros', { bancoLibros: v }, 'participacion')}
          />
          <Interruptor
            etiqueta="Familia socia del AMPA"
            ayuda="No es lo mismo que el permiso de fotos del AMPA"
            puesto={ampa}
            editable
            guardando={guardando === 'ampa'}
            onCambiar={(v) => guardar('ampa', { ampa: v }, 'participacion')}
          />
        </div>
      )}

      {puedeServicios && (
        <div className="mt-2.5 space-y-1 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Comedor y complementarias</p>
          <Interruptor
            etiqueta="Comedor"
            ayuda="Se queda a comer en el colegio"
            puesto={comedor}
            editable
            guardando={guardando === 'comedor'}
            onCambiar={(v) => guardar('comedor', { comedor: v }, 'servicios')}
          />
          {complementarias !== null && (
            <Interruptor
              etiqueta="Actividades complementarias"
              ayuda="Solo Infantil y Primaria"
              puesto={complementarias}
              editable
              guardando={guardando === 'complementarias'}
              onCambiar={(v) => guardar('complementarias', { complementarias: v }, 'servicios')}
            />
          )}
        </div>
      )}
    </Tarjeta>
  );
}

// ─── Piezas ───────────────────────────────────────────────────────────────────

const ESTADOS: { valor: Estado; texto: string; icono: React.ReactNode; puesto: string }[] = [
  {
    valor: true,
    texto: 'Sí',
    icono: <Check className="h-3.5 w-3.5" />,
    puesto: 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950',
  },
  {
    valor: false,
    texto: 'No',
    icono: <X className="h-3.5 w-3.5" />,
    puesto: 'bg-red-600 text-white dark:bg-red-500 dark:text-red-950',
  },
  {
    valor: null,
    texto: 'No consta',
    icono: <Minus className="h-3.5 w-3.5" />,
    puesto: 'bg-zinc-500 text-white dark:bg-zinc-400 dark:text-zinc-900',
  },
];

function Fila({
  campo,
  valor,
  editable,
  guardando,
  onElegir,
}: {
  campo: CampoProteccion;
  valor: Estado;
  editable: boolean;
  guardando: boolean;
  onElegir: (valor: Estado) => void;
}) {
  const label = PROTECCION_LABELS[campo];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="min-w-0">
        <p className="text-sm text-zinc-800 dark:text-zinc-100">{label.titulo}</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{label.ayuda}</p>
      </div>
      {editable ? (
        // Tres botones de verdad y no un desplegable: en un iPad, elegir entre tres cosas
        // con un select son tres toques y un menú que tapa la fila.
        // La ruedecita va fuera, a la izquierda y en absoluto: aparecer no empuja los botones.
        <div className="relative flex shrink-0 items-center gap-0.5 rounded-xl bg-zinc-100 p-0.5 dark:bg-zinc-800">
          {guardando && <Loader2 aria-hidden className="absolute top-1/2 -left-5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-zinc-500" />}
          {ESTADOS.map((e) => {
            const puesto = valor === e.valor;
            return (
              <button
                key={String(e.valor)}
                type="button"
                disabled={guardando}
                aria-pressed={puesto}
                onClick={() => !puesto && onElegir(e.valor)}
                className={`inline-flex h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 ${
                  puesto ? e.puesto : 'text-zinc-500 hover:bg-white dark:text-zinc-400 dark:hover:bg-zinc-700'
                }`}
              >
                {e.icono}
                <span className={e.valor === null ? 'hidden sm:inline' : ''}>{e.texto}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <Valor valor={valor} />
      )}
    </div>
  );
}

function Valor({ valor }: { valor: Estado }) {
  const e = ESTADOS.find((x) => x.valor === valor)!;
  const tono =
    valor === true
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
      : valor === false
        ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
        : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400';
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${tono}`}>
      {e.icono} {e.texto}
    </span>
  );
}

function Interruptor({
  etiqueta,
  ayuda,
  puesto,
  peligro = false,
  editable,
  guardando,
  onCambiar,
}: {
  etiqueta: string;
  ayuda?: string;
  puesto: boolean;
  /** El «sí» es lo raro y va en rojo (desestimar el correo). */
  peligro?: boolean;
  editable: boolean;
  guardando: boolean;
  onCambiar: (valor: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm text-zinc-800 dark:text-zinc-100">{etiqueta}</p>
        {ayuda && <p className="text-xs text-zinc-500 dark:text-zinc-400">{ayuda}</p>}
      </div>
      {editable ? (
        <button
          type="button"
          role="switch"
          aria-checked={puesto}
          aria-label={etiqueta}
          disabled={guardando}
          onClick={() => onCambiar(!puesto)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
            puesto
              ? peligro
                ? 'bg-red-600 dark:bg-red-500'
                : 'bg-emerald-600 dark:bg-emerald-500'
              : 'bg-zinc-300 dark:bg-zinc-700'
          }`}
        >
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-white transition-transform dark:bg-zinc-100 ${
              puesto ? 'translate-x-[1.375rem]' : 'translate-x-0.5'
            }`}
          >
            {guardando && <Loader2 className="h-3 w-3 animate-spin text-zinc-500" />}
          </span>
        </button>
      ) : (
        <span
          className={`shrink-0 text-xs ${puesto && peligro ? 'font-medium text-red-600 dark:text-red-400' : 'text-zinc-500'}`}
        >
          {puesto ? 'Sí' : 'No'}
        </span>
      )}
    </div>
  );
}
