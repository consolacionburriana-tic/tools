'use client';

// La protección de datos de una clase entera, en una tabla.
//
// Por qué existe: la ficha sirve para consultar a UNA persona, pero llenar esto son 639
// alumnos × 5 casillas. A mano no lo hace nadie, así que la forma real de trabajar es la
// que pidió David: **poner todo a «sí» y luego ir marcando los noes**.
//
// Desde el 23-sep-2026 (David) la tabla se ve con DOS columnas y no con cinco:
//
//  1. **Protección de datos** — un check general sí / no. No es un dato aparte: se deduce de
//     los cuatro permisos (`generalProteccion`), y un toque los pone todos a sí o todos a no.
//     Si la familia ha dicho que no a una sola cosa sale «parcial» en ámbar, que es la señal
//     de que hay que desplegar. Si no hay ningún no pero falta alguno por contestar, sale
//     «3/4» (cuántos sí): no es la rayita de «nada marcado», que solo se pinta con los cuatro
//     en blanco (Jose Miguel, 13-oct-2026).
//  2. **Correo del alumno** — la desestimación del correo electrónico. Lo normal es que no
//     se desestime (verde); si la familia lo desestima, rojo.
//
// Las cuatro de detalle (imagen, redes, AMPA, ONG) se despliegan con un toque en la cabecera.
// El «documento firmado» se quitó: no se usaba y en la BBDD estaba a false en las 645 filas.

import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, FileDown, Minus, X } from 'lucide-react';
import {
  CAMPOS_PROTECCION,
  PROTECCION_LABELS,
  autorizadosDeCuatro,
  generalProteccion,
  noAutorizados,
  noPuedeSalirEnFotos,
  sinConstar,
  siguienteGeneral,
  type CampoProteccion,
  type GeneralProteccion,
} from '@/lib/alumnado';
import type { ClaveColumna } from '@/lib/alumnado-informe';
import type { AlumnoLista, ProteccionLista } from '@/lib/alumnado-server';
import { BarraTabla, BotonMasivo, Celda, CeldaAlumno, ColumnaBoton, useGuardado, type TonoTabla } from './piezas-tabla';
import { Button } from '@/components/ui/button';
import { Filtro, Filtros } from '@/components/ui/filtro';
import { Candado, useCandado } from '@/components/ui/candado';

type FiltroPd = 'todos' | 'sin-fotos' | 'algun-no' | 'sin-contestar';

type Estado = boolean | null;
type Cambios = Partial<Record<CampoProteccion, Estado>> & { desestimaCorreo?: boolean };

/** El ciclo de un toque. «No consta» es el final, no el principio: ya se parte de «sí». */
const SIGUIENTE: Record<string, Estado> = { true: false, false: null, null: true };

const TONO_PERMISO: Record<string, TonoTabla> = { true: 'si', false: 'no', null: 'gris' };
const ICONO: Record<string, React.ReactNode> = {
  true: <Check className="h-4 w-4" />,
  false: <X className="h-4 w-4" />,
  null: <Minus className="h-4 w-4" />,
};

const GENERAL: Record<string, { tono: TonoTabla; texto: React.ReactNode; titulo: string }> = {
  si: { tono: 'si', texto: <Check className="h-4 w-4" />, titulo: 'Autoriza todo' },
  no: { tono: 'no', texto: <X className="h-4 w-4" />, titulo: 'No autoriza nada' },
  // Imagen y redes en sí; solo AMPA/ONG dicen no. El texto («parcial») se pone en la celda.
  externos: { tono: 'suave', texto: null, titulo: 'Imagen y redes en sí; la familia ha dicho que no a AMPA u ONG (hacia el colegio, sin problema)' },
  parcial: { tono: 'aviso', texto: 'Parcial', titulo: 'Ha dicho que no a algo: despliega para ver a qué' },
  // El texto («3/4») y el título («falta ONG») dependen del alumno: se ponen en la fila.
  incompleto: { tono: 'falta', texto: null, titulo: 'Falta por contestar' },
  null: { tono: 'gris', texto: <Minus className="h-4 w-4" />, titulo: 'Sin constar: no hay nada marcado' },
};

const todos = (valor: Estado): Cambios => ({ imagen: valor, redes: valor, ampa: valor, ong: valor });

export function TablaProteccion({
  alumnos,
  ambito,
  conClase,
  puedeEditar: puedeEditarPermiso,
  onCambio,
  onInforme,
}: {
  /** Los que se ven ahora mismo: la clase elegida, o el resultado de la búsqueda. */
  alumnos: AlumnoLista[];
  /** Cómo se llama lo que hay delante («2º ESO B»), para que lo masivo diga a qué afecta. */
  ambito: string;
  /** ¿Se ven varias clases a la vez? Entonces cada fila dice la suya. */
  conClase: boolean;
  puedeEditar: boolean;
  onCambio: (filas: (ProteccionLista & { id: string })[]) => void;
  onInforme: (columnas: ClaveColumna[], filtro?: string) => void;
}) {
  const [detalle, setDetalle] = useState(false);
  // Entra bloqueada (David, 3-nov-2026): para tocar algo hay que desbloquear primero.
  const candado = useCandado();
  const puedeEditar = puedeEditarPermiso && candado.abierto;
  const [filtro, setFiltro] = useState<FiltroPd>('todos');
  const { guardando, pendiente, enviar, pedir, confirmacion } = useGuardado();

  const conPd = alumnos.filter((a) => a.proteccion);
  const sinPd = alumnos.length - conPd.length;
  // Lo que se ve con el filtro puesto. Lo masivo y el informe trabajan sobre ESTO, no sobre la clase
  // entera: si se filtra «no pueden salir» y se pulsa «todos sí», se habla de esas filas.
  const coincide = (a: AlumnoLista, f: FiltroPd) => {
    const pd = a.proteccion!;
    const g = generalProteccion(pd);
    if (f === 'sin-fotos') return noPuedeSalirEnFotos(pd);
    if (f === 'algun-no') return g === 'no' || g === 'parcial' || g === 'externos';
    if (f === 'sin-contestar') return g === 'incompleto' || g === null;
    return true;
  };
  const filas = conPd.filter((a) => coincide(a, filtro));
  const textoFiltro: Record<FiltroPd, string> = {
    todos: '',
    'sin-fotos': 'no pueden salir en fotos',
    'algun-no': 'con algún no',
    'sin-contestar': 'sin contestar',
  };
  const ambitoMasivo = filtro === 'todos' ? ambito : `${ambito} · ${textoFiltro[filtro]}`;

  async function guardar(clave: string, ids: string[], cambios: Cambios) {
    if (ids.length === 0) return;
    candado.tocar();
    const datos = await enviar<{ filas: (ProteccionLista & { id: string })[] }>(
      clave,
      '/api/alumnado/proteccion',
      { eduStudentIds: ids, cambios },
      ids.length > 1 ? `${ids.length} alumnos actualizados` : undefined,
    );
    if (datos) onCambio(datos.filas);
  }

  /** Lo masivo pregunta primero, en palabras y con el número de alumnos. */
  const masivo = (clave: string, pregunta: string, boton: string, tono: 'verde' | 'rojo' | 'neutro', cambios: Cambios) =>
    pedir({
      clave,
      pregunta: `${pregunta} · ${filas.length} ${filas.length === 1 ? 'alumno' : 'alumnos'} de ${ambitoMasivo}`,
      boton,
      tono,
      hacer: () => guardar(clave, filas.map((a) => a.id), cambios),
    });
  const esperando = (clave: string) => pendiente?.clave === clave;

  if (conPd.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center text-sm text-zinc-500 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
        Aquí no hay ningún alumno cuya protección de datos te toque: se ve la de tu etapa.
      </div>
    );
  }

  const generales = conPd.map((a) => generalProteccion(a.proteccion!));
  const noes = generales.filter((g) => g === 'no' || g === 'parcial').length;
  const soloExternos = generales.filter((g) => g === 'externos').length;
  const sinFotos = conPd.filter((a) => noPuedeSalirEnFotos(a.proteccion!)).length;
  const aMedias = generales.filter((g) => g === 'incompleto' || g === null).length;
  const desestiman = conPd.filter((a) => a.proteccion!.desestimaCorreo).length;

  return (
    <div className="space-y-2">
      <BarraTabla
        ambito={ambito}
        cuantos={conPd.length}
        extra={
          <>
            {sinFotos > 0 && <span className="text-red-600 dark:text-red-400"> · {sinFotos} no pueden salir en fotos</span>}
            {noes > 0 && <span className="text-amber-600 dark:text-amber-400"> · {noes} con algún no</span>}
            {soloExternos > 0 && <span className="text-zinc-500"> · {soloExternos} solo sin AMPA/ONG</span>}
            {aMedias > 0 && <span className="text-zinc-500"> · {aMedias} sin contestar del todo</span>}
            {desestiman > 0 && <span className="text-red-600 dark:text-red-400"> · {desestiman} sin correo</span>}
            {sinPd > 0 && <span className="text-zinc-500 dark:text-zinc-400"> · {sinPd} fuera de tu etapa</span>}
          </>
        }
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            filtro === 'sin-fotos'
              ? // Lo que necesita Comunicación: la lista de quien NO puede salir, con el porqué.
                onInforme(['pd_fotos', 'pd_imagen', 'pd_redes', 'pd_ampa', 'pd_ong'], 'pd_fotos:no')
              : onInforme(detalle ? ['pd', 'pd_imagen', 'pd_redes', 'pd_ampa', 'pd_ong', 'pd_correo'] : ['pd', 'pd_correo'])
          }
        >
          <FileDown aria-hidden /> {filtro === 'sin-fotos' ? 'Informe: no pueden salir' : 'Informe'}
        </Button>
        {puedeEditarPermiso && <Candado {...candado} que="editar la protección de datos" />}
        {puedeEditar && (
          <>
            <BotonMasivo
              activa={esperando('todo-si')}
              ocupada={guardando === 'todo-si'}
              texto="Poner todo a SÍ"
              tono="verde"
              onClick={() => masivo('todo-si', '¿Autorizar los cuatro permisos (imagen, redes, AMPA y ONG)?', 'Sí, todo a SÍ', 'verde', todos(true))}
            />
            <BotonMasivo
              activa={esperando('limpiar')}
              ocupada={guardando === 'limpiar'}
              texto="Dejar sin constar"
              tono="gris"
              onClick={() => masivo('limpiar', '¿Borrar los cuatro permisos y dejarlos sin constar?', 'Sí, dejar sin constar', 'neutro', todos(null))}
            />
          </>
        )}
      </BarraTabla>

      {/* Filtrar: «¿quién NO puede salir en las fotos?» es la pregunta de Comunicación. */}
      <Filtros etiqueta="Mostrar">
        <Filtro activo={filtro === 'todos'} cuenta={conPd.length} onClick={() => setFiltro('todos')}>Todos</Filtro>
        <Filtro activo={filtro === 'sin-fotos'} cuenta={sinFotos} onClick={() => setFiltro('sin-fotos')}>No pueden salir en fotos</Filtro>
        <Filtro activo={filtro === 'algun-no'} cuenta={generales.filter((g) => g === 'no' || g === 'parcial' || g === 'externos').length} onClick={() => setFiltro('algun-no')}>Con algún no</Filtro>
        <Filtro activo={filtro === 'sin-contestar'} cuenta={aMedias} onClick={() => setFiltro('sin-contestar')}>Sin contestar</Filtro>
      </Filtros>

      {confirmacion}

      <div className="overflow-x-auto overscroll-x-contain rounded-2xl bg-white ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
        <table className="w-full min-w-[24rem] text-sm">
          <thead>
            <tr className="border-b border-zinc-100 dark:border-zinc-800">
              <th className="p-2 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Alumno</th>
              <th className="p-2 align-bottom">
                <span className="flex items-center justify-center gap-1">
                  <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">Protección de datos</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDetalle((d) => !d)}
                    aria-expanded={detalle}
                    title={detalle ? 'Plegar el detalle' : 'Ver imagen, redes, AMPA y ONG por separado'}
                    className="gap-1 px-2 text-xs text-blue-700 dark:text-blue-400"
                  >
                    {detalle ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
                    {detalle ? 'plegar' : 'detalle'}
                  </Button>
                </span>
                {puedeEditar && (
                  <span className="mt-1 flex justify-center gap-0.5">
                    <ColumnaBoton
                      activa={esperando('general-si')}
                      ocupada={guardando === 'general-si'}
                      tono="verde"
                      texto="Todos sí"
                      titulo={`Protección de datos: todos sí en ${ambito}`}
                      onClick={() => masivo('general-si', '¿Protección de datos a SÍ (los cuatro permisos)?', 'Sí, todos a SÍ', 'verde', todos(true))}
                    >
                      <Check className="h-3 w-3" />
                    </ColumnaBoton>
                    <ColumnaBoton
                      activa={esperando('general-no')}
                      ocupada={guardando === 'general-no'}
                      tono="rojo"
                      texto="Todos no"
                      titulo={`Protección de datos: todos no en ${ambito}`}
                      onClick={() => masivo('general-no', '¿Protección de datos a NO (los cuatro permisos)?', 'Sí, todos a NO', 'rojo', todos(false))}
                    >
                      <X className="h-3 w-3" />
                    </ColumnaBoton>
                  </span>
                )}
              </th>
              {detalle &&
                CAMPOS_PROTECCION.map((campo) => (
                  <th key={campo} className="bg-zinc-50/70 p-2 align-bottom dark:bg-zinc-800/30">
                    <span className="block text-center text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {PROTECCION_LABELS[campo].titulo}
                    </span>
                    {puedeEditar && (
                      <span className="mt-1 flex justify-center gap-0.5">
                        <ColumnaBoton
                          activa={esperando(`${campo}-si`)}
                          ocupada={guardando === `${campo}-si`}
                          tono="verde"
                          texto="Sí"
                          titulo={`Poner «${PROTECCION_LABELS[campo].titulo}» a sí en ${ambito}`}
                          onClick={() =>
                            masivo(`${campo}-si`, `¿«${PROTECCION_LABELS[campo].titulo}» a SÍ?`, 'Sí, todos a SÍ', 'verde', { [campo]: true })
                          }
                        >
                          <Check className="h-3 w-3" />
                        </ColumnaBoton>
                        <ColumnaBoton
                          activa={esperando(`${campo}-no`)}
                          ocupada={guardando === `${campo}-no`}
                          tono="rojo"
                          texto="No"
                          titulo={`Poner «${PROTECCION_LABELS[campo].titulo}» a no en ${ambito}`}
                          onClick={() =>
                            masivo(`${campo}-no`, `¿«${PROTECCION_LABELS[campo].titulo}» a NO?`, 'Sí, todos a NO', 'rojo', { [campo]: false })
                          }
                        >
                          <X className="h-3 w-3" />
                        </ColumnaBoton>
                      </span>
                    )}
                  </th>
                ))}
              <th className="p-2 align-bottom">
                <span className="block text-center text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                  Desestima correo alumno
                </span>
                {puedeEditar && (
                  <span className="mt-1 flex justify-center gap-0.5">
                    <ColumnaBoton
                      activa={esperando('correo-no')}
                      ocupada={guardando === 'correo-no'}
                      tono="verde"
                      texto="Nadie"
                      titulo={`Nadie desestima el correo en ${ambito}`}
                      onClick={() =>
                        masivo('correo-no', '¿Marcar que NADIE desestima el correo?', 'Sí, nadie desestima', 'verde', { desestimaCorreo: false })
                      }
                    >
                      <Check className="h-3 w-3" />
                    </ColumnaBoton>
                    <ColumnaBoton
                      activa={esperando('correo-si')}
                      ocupada={guardando === 'correo-si'}
                      tono="rojo"
                      texto="Todos"
                      titulo={`Todos desestiman el correo en ${ambito}`}
                      onClick={() =>
                        masivo('correo-si', '¿Marcar que TODOS desestiman el correo?', 'Sí, todos desestiman', 'rojo', { desestimaCorreo: true })
                      }
                    >
                      <X className="h-3 w-3" />
                    </ColumnaBoton>
                  </span>
                )}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {filas.length === 0 && (
              <tr>
                <td colSpan={4 + (detalle ? CAMPOS_PROTECCION.length : 0)} className="p-6 text-center text-sm text-zinc-500">
                  Nadie con este filtro en {ambito}.
                </td>
              </tr>
            )}
            {filas.map((a) => {
              const pd = a.proteccion!;
              const general: GeneralProteccion = generalProteccion(pd);
              const base = GENERAL[String(general)];
              const g =
                general === 'incompleto'
                  ? { ...base, texto: autorizadosDeCuatro(pd), titulo: `Sí a ${autorizadosDeCuatro(pd)}; falta ${sinConstar(pd).join(', ')}` }
                  : general === 'externos'
                    ? {
                        ...base,
                        titulo: `Imagen y redes en sí; no a ${noAutorizados(pd).join(' y ')} (hacia el colegio, sin problema)`,
                        texto: (
                          <span className="flex items-center gap-0.5 font-medium">
                            <Check className="h-3.5 w-3.5" />
                            parcial
                          </span>
                        ),
                      }
                    : base;
              return (
                <tr key={a.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                  <CeldaAlumno numero={a.numero} nombre={a.completo} clase={conClase ? a.clase : undefined} />
                  <td className="p-1 text-center">
                    <Celda
                      tono={g.tono}
                      ancho="w-16"
                      editable={puedeEditar}
                      ocupada={guardando === `${a.id}-general`}
                      etiqueta={`${g.titulo} · ${a.completo}`}
                      onTocar={() => guardar(`${a.id}-general`, [a.id], todos(siguienteGeneral(general)))}
                    >
                      {g.texto}
                    </Celda>
                  </td>
                  {detalle &&
                    CAMPOS_PROTECCION.map((campo) => (
                      <td key={campo} className="bg-zinc-50/70 p-1 text-center dark:bg-zinc-800/30">
                        <Celda
                          tono={TONO_PERMISO[String(pd[campo])]}
                          editable={puedeEditar}
                          ocupada={guardando === `${a.id}-${campo}`}
                          etiqueta={`${PROTECCION_LABELS[campo].titulo} de ${a.completo}`}
                          onTocar={() =>
                            guardar(`${a.id}-${campo}`, [a.id], { [campo]: SIGUIENTE[String(pd[campo])] })
                          }
                        >
                          {ICONO[String(pd[campo])]}
                        </Celda>
                      </td>
                    ))}
                  <td className="p-1 text-center">
                    <Celda
                      // Aquí el «sí» es lo raro: desestimar el correo sale en rojo.
                      tono={pd.desestimaCorreo ? 'no' : 'si'}
                      ancho="w-16"
                      editable={puedeEditar}
                      ocupada={guardando === `${a.id}-correo`}
                      etiqueta={`${pd.desestimaCorreo ? 'Desestima' : 'No desestima'} el correo · ${a.completo}`}
                      onTocar={() => guardar(`${a.id}-correo`, [a.id], { desestimaCorreo: !pd.desestimaCorreo })}
                    >
                      {pd.desestimaCorreo ? 'Desestima' : <Check className="h-4 w-4" />}
                    </Celda>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="px-1 text-xs text-zinc-500 dark:text-zinc-400">
        La columna general pone los cuatro permisos a{' '}
        <strong className="font-medium text-emerald-600 dark:text-emerald-400">sí</strong> o a{' '}
        <strong className="font-medium text-red-600 dark:text-red-400">no</strong> de un toque;
        <strong className="font-medium text-amber-600 dark:text-amber-400"> parcial</strong> en ámbar es que hay algún no
        a imagen o redes (despliega el detalle para verlo); el <strong className="font-medium text-emerald-600 dark:text-emerald-400">sí
        apagado con «parcial»</strong> es que imagen y redes están en sí y solo se ha dicho que no a AMPA u ONG, que hacia el colegio
        no cambia nada; <strong className="font-medium text-zinc-600 dark:text-zinc-300">3/4</strong> es
        que no hay ningún no pero falta alguno por contestar, y la rayita, que no hay nada marcado. En el correo, verde es lo normal: la familia no lo desestima.
        {!puedeEditarPermiso && ' Aquí solo miras: esto lo cambian secretaría, dirección o TIC.'}
        {puedeEditarPermiso && !puedeEditar && ' Está bloqueada: desbloquea con el candado para editar.'}
      </p>
    </div>
  );
}
