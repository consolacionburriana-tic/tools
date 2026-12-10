import { describe, expect, it } from 'vitest';
import { contar } from './guardia-diseno';

const R = 'src/components/x/pantalla.tsx';

describe('guardia del diseño', () => {
  it('cuenta alturas en vh y h-screen, no en dvh', () => {
    expect(contar(R, '<div className="min-h-screen max-h-[85vh] h-[calc(100vh-4rem)]" />').vh).toBe(3);
    expect(contar(R, '<div className="min-h-dvh max-h-[85dvh] h-[calc(100dvh-4rem)]" />').vh).toBeUndefined();
  });

  it('cuenta lo que nace de scale(0), no de 0,5', () => {
    expect(contar(R, 'initial={{ scale: 0, opacity: 0 }} animate={{ scale: [0, 1.2, 1] }} className="scale-0"').escala0).toBe(3);
    expect(contar(R, 'initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: [0.95, 1] }} className="scale-95"').escala0).toBeUndefined();
  });

  it('no mira las piezas de ui/', () => {
    expect(contar('src/components/ui/dialog.tsx', 'className="max-h-[85vh]"')).toEqual({});
  });
});
