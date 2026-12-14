import { describe, expect, it } from 'vitest';
import {
  camposQueCambian,
  clavesExtraQueCambian,
  mantenerPorDefecto,
  ordenarPlanProfes,
  textoValorProfe,
  type CamposProfeSync,
  type PlanProfes,
} from '@/lib/educamos-profes';

const campos = (o: Partial<CamposProfeSync> = {}): CamposProfeSync => ({
  alias: 'MPIT0',
  educamosPersonaId: 'guid',
  nombre: 'MERITXELL',
  apellido1: 'PITARCH',
  apellido2: 'CARBONELL',
  dni: null,
  sexo: 'M',
  fechaNacimiento: null,
  email: 'meri@cole.com',
  emailOtro: null,
  movilPersonal: null,
  fechaAlta: '2026-04-23',
  fechaBaja: null,
  esTutor: false,
  claseTutor: null,
  etapa: null,
  ...o,
});

describe('camposQueCambian', () => {
  it('sin diferencias, nada', () => {
    expect(camposQueCambian(campos(), campos())).toEqual({});
  });

  it('un vacío del fichero no borra un dato', () => {
    expect(camposQueCambian(campos({ dni: '123' }), campos({ dni: null }))).toEqual({});
  });

  it('la fecha de baja, la tutoría y la clase sí se vacían', () => {
    expect(
      camposQueCambian(campos({ fechaBaja: '2026-06-01', esTutor: true, claseTutor: '3PRI A' }), campos()),
    ).toEqual({ fechaBaja: null, esTutor: false, claseTutor: null });
  });

  it('cambio normal de campo', () => {
    expect(camposQueCambian(campos(), campos({ fechaBaja: '2026-06-01', movilPersonal: '600' }))).toEqual({
      fechaBaja: '2026-06-01',
      movilPersonal: '600',
    });
  });
});

describe('textoValorProfe', () => {
  it('fechas en dd/mm/aaaa, sí/no y vacíos a null', () => {
    expect(textoValorProfe('2026-06-01')).toBe('01/06/2026');
    expect(textoValorProfe(true)).toBe('Sí');
    expect(textoValorProfe(false)).toBe('No');
    expect(textoValorProfe('')).toBeNull();
    expect(textoValorProfe(null)).toBeNull();
    expect(textoValorProfe('3PRI A')).toBe('3PRI A');
  });
});

describe('clavesExtraQueCambian', () => {
  it('solo las que añade o cambia el fichero', () => {
    expect(clavesExtraQueCambian({ A: '1', B: '2' }, { A: '1', B: '3', C: '4' })).toEqual(['B', 'C']);
    expect(clavesExtraQueCambian(null, { A: '1' })).toEqual(['A']);
  });
});

describe('mantenerPorDefecto y orden', () => {
  const plan: PlanProfes = {
    altas: [],
    cambios: [],
    reactivados: [],
    sinCambios: [],
    coberturas: { nuevas: [], actualizadas: [], apagadas: [] },
    desactivados: [
      { id: 'z', nombre: 'ZOE', alias: null, fechaBaja: '2026-06-30', cubre: [], mantenido: false },
      { id: 'm', nombre: 'MERITXELL', alias: 'MPIT0', fechaBaja: '2026-06-01', cubre: [{ titular: 'CARLOS', desde: '2026-11-02' }], mantenido: false },
    ],
  };

  it('quien cubre una baja se queda activo por defecto', () => {
    expect(mantenerPorDefecto(plan)).toEqual(['m']);
  });

  it('ordena por nombre', () => {
    expect(ordenarPlanProfes(plan).desactivados.map((d) => d.id)).toEqual(['m', 'z']);
  });
});
