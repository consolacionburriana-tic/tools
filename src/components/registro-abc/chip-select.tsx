'use client';

import { Filtro, Filtros } from '@/components/ui/filtro';

interface Option {
  value: string;
  label: string;
}

interface ChipSelectProps {
  options: Option[];
  value: string | null;
  onChange: (value: string) => void;
  /** Para el lector de pantalla («Dónde ocurre»). */
  etiqueta?: string;
}

// 48 px y, si la frase no cabe en el ancho (390 px, «Clases después del patio» con el visto…),
// se parte en dos líneas en vez de salirse de la tarjeta.
export const CLASE_PASTILLA = 'h-auto min-h-12 max-w-full px-5 py-2 text-left whitespace-normal';

// Elegir una opción de la lista: las pastillas comunes (`Filtro`), la elegida en negro, a
// 48 px como en Puntualidad porque se rellena de pie, con el iPad en la mano.
export function ChipSelect({ options, value, onChange, etiqueta = 'Elige una opción' }: ChipSelectProps) {
  return (
    <Filtros etiqueta={etiqueta}>
      {options.map((opt) => (
        <Filtro key={opt.value} activo={value === opt.value} onClick={() => onChange(opt.value)} acento="verde" className={CLASE_PASTILLA}>
          {opt.label}
        </Filtro>
      ))}
    </Filtros>
  );
}
