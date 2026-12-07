export const dynamic = 'force-dynamic';

import { getAbcStudentsPanel } from '@/lib/abc-server';
import { Alumnado } from './alumnado';

// El alumnado del módulo se lee aquí y la página sale ya con la lista: el `loading.tsx`
// cubre la espera de la navegación y no hay un segundo esqueleto después.
export default async function AlumnosPage() {
  const alumnos = await getAbcStudentsPanel();
  return <Alumnado inicial={alumnos} />;
}
