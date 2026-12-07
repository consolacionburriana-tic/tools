export const dynamic = 'force-dynamic';

import { cookies } from 'next/headers';
import { FILTROS_ABC_KEY, leerFiltrosAbc } from '@/lib/abc';
import { getAbcStudentsPanel } from '@/lib/abc-server';
import { Registros } from './registros';

// El filtro guardado y el alumnado salen del servidor: así la página se pinta ya con lo que
// se estaba mirando, en vez de abrir con «Este curso» y cambiar a lo guardado al cargar.
export default async function RegistrosPage() {
  const [galletas, alumnos] = await Promise.all([cookies(), getAbcStudentsPanel()]);
  const guardados = leerFiltrosAbc(galletas.get(FILTROS_ABC_KEY)?.value);
  // Un alumno que ya no está en el módulo no filtra nada.
  const filtros = { ...guardados, alumnoIds: guardados.alumnoIds.filter((id) => alumnos.some((a) => a.id === id)) };
  return <Registros alumnos={alumnos} filtrosIniciales={filtros} />;
}
