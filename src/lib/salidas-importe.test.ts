import { describe, expect, it } from 'vitest';
import { importeEuros, plural } from './salidas';

// toLocaleString mete un espacio duro antes del «€»: se normaliza para comparar.
const n = (s: string) => s.replace(/\s/g, ' ');

describe('importeEuros', () => {
  it('pone coma decimal y el símbolo detrás', () => {
    expect(n(importeEuros('12.50'))).toBe('12,50 €');
    expect(n(importeEuros('12.5'))).toBe('12,50 €');
  });
  it('los enteros, sin decimales', () => {
    expect(n(importeEuros('15'))).toBe('15 €');
    expect(n(importeEuros('15.00'))).toBe('15 €');
  });
  it('sin importe o con basura, vacío', () => {
    expect(importeEuros(null)).toBe('');
    expect(importeEuros('')).toBe('');
    expect(importeEuros('abc')).toBe('');
  });
});

describe('plural', () => {
  it('concuerda con el número', () => {
    expect(plural(1, 'familia', 'familias')).toBe('1 familia');
    expect(plural(0, 'familia', 'familias')).toBe('0 familias');
    expect(plural(3, 'familia', 'familias')).toBe('3 familias');
  });
});
