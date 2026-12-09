'use client';

import { FILTROS_ABC_KEY, escribirFiltrosAbc, type FiltrosAbc } from '@/lib/abc';

/** Deja el filtro en la galleta que lee el servidor al abrir Registros (un año, solo bajo /gestion/abc). */
export function guardarFiltrosAbc(filtros: FiltrosAbc): void {
  document.cookie = `${FILTROS_ABC_KEY}=${encodeURIComponent(escribirFiltrosAbc(filtros))}; path=/gestion/abc; max-age=31536000; samesite=lax`;
}
