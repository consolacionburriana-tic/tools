import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { PDFDocument } from 'pdf-lib';
import {
  aCentimos,
  ampliarCaducidad,
  claseDe,
  comprobaciones,
  cursoEducamos,
  cursosDelInforme,
  diferencias,
  esTokenCobro,
  estadoEnlace,
  eurosC,
  ficheroPorId,
  ficherosDelInforme,
  filasEducamos,
  hayDiferencias,
  leerInforme,
  porLicencia,
  resumenPorCurso,
  sumarMeses,
  totalesInforme,
  ultimasDescargas,
  type AlumnoCobro,
  type InformeCobro,
} from '@/lib/licencias-cobro';
import { educamosXlsx, educamosZip, informeCobroPdf, informeCobroXlsx } from '@/lib/licencias-cobro-ficheros';

// Datos inventados con la forma real: un 6º EP, dos de 1º ESO, uno de 3º PDC y uno sin ID.
const ING = { cod: '1ESO-ING', asignatura: 'INGLÉS', editorial: 'Cambridge', lengua: 'Inglés', centimos: 2760 };
const FRAN = { cod: '1ESO-FRAN', asignatura: 'OPTATIVA FRANCÉS', editorial: 'SM', lengua: 'Francés', centimos: 2340 };

const alumno = (a: Partial<AlumnoCobro> & Pick<AlumnoCobro, 'id' | 'apellidos'>): AlumnoCobro => ({
  codAlu: `13${a.id.toUpperCase()}`,
  educamosId: `guid-${a.id}`,
  curso: '1ESO',
  cursoPedido: '1ESO',
  letra: 'A',
  nombre: 'Ana',
  licencias: [ING],
  centimos: 2760,
  ...a,
});

const INFORME: InformeCobro = {
  version: 1,
  campania: 'Licencias 2030/31',
  cursoEscolar: '2030/2031',
  generadoAt: '2030-12-03T12:05:00.000Z',
  alumnos: [
    alumno({ id: 'zz', apellidos: 'Zapata Ruiz', licencias: [ING, FRAN], centimos: 5100 }),
    alumno({ id: 'ab', apellidos: 'Ábalos Gil' }),
    alumno({
      id: 'pd',
      apellidos: 'Pérez Sol',
      curso: '3ESO',
      cursoPedido: '3PDC',
      letra: 'PDC',
      licencias: [{ cod: '3ESO-PDC-CIEN', asignatura: 'Ámbito Científico', editorial: 'Anaya', lengua: 'Castellano', centimos: 2375 }],
      centimos: 2375,
    }),
    alumno({
      id: 'ep',
      apellidos: 'Ortiz Mas',
      curso: '6PRI',
      cursoPedido: '6PRI',
      letra: 'B',
      licencias: [{ ...ING, cod: '6EP-ING' }],
    }),
    alumno({ id: 'si', apellidos: 'Sin Id', educamosId: null }),
  ],
};

describe('dinero y cursos', () => {
  it('pasa a céntimos sin arrastrar decimales', () => {
    expect(aCentimos('27.60')).toBe(2760);
    expect(aCentimos(23.75)).toBe(2375);
    expect(aCentimos(null)).toBe(0);
    expect(aCentimos('x')).toBe(0);
    expect(eurosC(171960)).toMatch(/1\.?719,60\s€/);
  });

  it('mete los PDC en su curso de ESO para Educamos', () => {
    expect(cursoEducamos('3PDC')).toBe('3ESO');
    expect(cursoEducamos('4PDC')).toBe('4ESO');
    expect(cursoEducamos('6PRI')).toBe('6PRI');
  });

  it('dice la clase con la letra, y el PDC como PDC', () => {
    expect(claseDe({ curso: '1ESO', cursoPedido: '1ESO', letra: 'B' })).toBe('1º ESO B');
    expect(claseDe({ curso: '3ESO', cursoPedido: '3PDC', letra: 'PDC' })).toBe('3º ESO PDC');
    expect(claseDe({ curso: '6PRI', cursoPedido: '6PRI', letra: null })).toBe('6º EP');
  });

  it('ordena los cursos de Primaria a 4º', () => {
    expect(cursosDelInforme(INFORME)).toEqual(['6PRI', '1ESO', '3ESO']);
  });
});

describe('resúmenes', () => {
  it('suma alumnos, licencias e importe por curso y en total', () => {
    const r = resumenPorCurso(INFORME);
    expect(r.find((x) => x.curso === '1ESO')).toEqual({ curso: '1ESO', alumnos: 3, licencias: 4, centimos: 10620, sinId: 1 });
    expect(totalesInforme(INFORME)).toEqual({ alumnos: 5, licencias: 6, centimos: 15755 });
  });

  it('cuenta unidades por curso y código, separando precios distintos', () => {
    const conOtroPrecio: InformeCobro = {
      ...INFORME,
      alumnos: [...INFORME.alumnos, alumno({ id: 'xx', apellidos: 'Caro', licencias: [{ ...ING, centimos: 2790 }], centimos: 2790 })],
    };
    const ing = porLicencia(conOtroPrecio).filter((f) => f.cod === '1ESO-ING');
    expect(ing.map((f) => [f.precioCentimos, f.unidades])).toEqual(
      expect.arrayContaining([
        [2760, 3],
        [2790, 1],
      ]),
    );
  });
});

describe('lo que va a Educamos', () => {
  it('una fila por alumno con importe e ID, ordenada por apellidos (sin acentos que la desordenen)', () => {
    expect(filasEducamos(INFORME, '1ESO')).toEqual([
      { educamosId: 'guid-ab', importe: 27.6 },
      { educamosId: 'guid-zz', importe: 51 },
    ]);
  });

  it('avisa de quien no tiene ID, de los descuadres y de los IDs repetidos', () => {
    const malo: InformeCobro = {
      ...INFORME,
      alumnos: [...INFORME.alumnos, alumno({ id: 'dd', apellidos: 'Doble', educamosId: 'guid-ab', centimos: 9999 })],
    };
    const c = comprobaciones(malo);
    expect(c.sinIdEducamos.map((a) => a.id)).toEqual(['si']);
    expect(c.descuadres.map((a) => a.id)).toEqual(['dd']);
    expect(c.idsRepetidos).toEqual(['guid-ab']);
    expect(comprobaciones({ ...INFORME, alumnos: INFORME.alumnos.filter((a) => a.educamosId) })).toEqual({
      sinIdEducamos: [],
      descuadres: [],
      idsRepetidos: [],
    });
  });

  it('escribe el .xlsx como los de siempre: hoja con el curso, sin cabecera, E = ID (texto), F = importe (número)', () => {
    const wb = XLSX.read(educamosXlsx(INFORME, '1ESO'));
    expect(wb.SheetNames).toEqual(['1ESO']);
    const ws = wb.Sheets['1ESO'];
    expect(ws['!ref']).toBe('E1:F2');
    expect(ws.E1).toMatchObject({ t: 's', v: 'guid-ab' });
    expect(ws.F1).toMatchObject({ t: 'n', v: 27.6 });
    expect(ws.F2).toMatchObject({ t: 'n', v: 51 });
    expect(ws.A1).toBeUndefined();
  });

  it('el .zip lleva un fichero por curso', async () => {
    const zip = await JSZip.loadAsync(await educamosZip(INFORME));
    expect(Object.keys(zip.files).sort()).toEqual([
      'Educamos-1ESO-licencias-2030-31.xlsx',
      'Educamos-3ESO-licencias-2030-31.xlsx',
      'Educamos-6PRI-licencias-2030-31.xlsx',
    ]);
  });
});

describe('ficheros del informe', () => {
  it('lista zip, un .xlsx por curso, Excel y PDF, y los encuentra por id', () => {
    const ids = ficherosDelInforme(INFORME).map((f) => f.id);
    expect(ids).toEqual(['educamos.zip', 'educamos-6PRI.xlsx', 'educamos-1ESO.xlsx', 'educamos-3ESO.xlsx', 'informe.xlsx', 'informe.pdf']);
    expect(ficheroPorId(INFORME, 'educamos-3ESO.xlsx')?.curso).toBe('3ESO');
    expect(ficheroPorId(INFORME, '../../etc/passwd')).toBeNull();
  });

  it('el Excel abre con sus hojas', async () => {
    const wb = XLSX.read(await informeCobroXlsx(INFORME));
    expect(wb.SheetNames).toEqual(['Resumen', 'Todos los alumnos', '6º EP', '1º ESO', '3º ESO', 'Por licencia', 'Para Educamos']);
    const todos = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['Todos los alumnos'], { header: 1 });
    expect(todos).toHaveLength(1 + 5 + 1); // cabecera, alumnos, total
  });

  it('el PDF tiene portada, una sección por curso y la de licencias, con marcadores', async () => {
    const pdf = await PDFDocument.load(await informeCobroPdf(INFORME));
    expect(pdf.getPageCount()).toBe(1 + 3 + 1);
    expect(pdf.catalog.toString()).toContain('/Outlines');
  });
});

describe('descargas', () => {
  const fich = ficherosDelInforme(INFORME);
  const gen = new Date('2030-12-03T12:00:00Z');

  it('solo cuenta lo bajado desde la última generación, y el zip vale por cada curso', () => {
    const d = ultimasDescargas(
      fich,
      [
        { fichero: 'informe.pdf', at: new Date('2030-12-03T11:00:00Z') }, // antes de actualizar: no vale
        { fichero: 'educamos.zip', at: new Date('2030-12-03T13:00:00Z'), por: null },
        { fichero: 'educamos-1ESO.xlsx', at: new Date('2030-12-03T14:00:00Z') },
      ],
      gen,
    );
    expect(d['informe.pdf']).toBeNull();
    expect(d['educamos-6PRI.xlsx']?.at.toISOString()).toBe('2030-12-03T13:00:00.000Z');
    expect(d['educamos-1ESO.xlsx']?.at.toISOString()).toBe('2030-12-03T14:00:00.000Z');
  });
});

describe('cambios desde la foto', () => {
  it('detecta pedidos nuevos, cambiados y quitados', () => {
    const ahora: InformeCobro = {
      ...INFORME,
      alumnos: [
        ...INFORME.alumnos.filter((a) => a.id !== 'si'),
        alumno({ id: 'nn', apellidos: 'Nuevo' }),
      ].map((a) => (a.id === 'ab' ? { ...a, licencias: [ING, FRAN], centimos: 5100 } : a)),
    };
    const d = diferencias(INFORME, ahora);
    expect(d).toMatchObject({ altas: 1, bajas: 1, cambiados: 1 });
    expect(hayDiferencias(diferencias(INFORME, INFORME))).toBe(false);
  });
});

describe('el enlace', () => {
  it('caduca a los tres meses, respetando el fin de mes', () => {
    expect(sumarMeses(new Date('2026-12-03T12:00:00Z'), 3).toISOString()).toBe('2027-03-03T12:00:00.000Z');
    expect(sumarMeses(new Date('2026-11-30T10:00:00Z'), 3).toISOString()).toBe('2027-02-28T10:00:00.000Z');
  });

  it('ampliar suma desde la caducidad si sigue vigente y desde hoy si ya caducó', () => {
    const hoy = new Date('2027-01-10T00:00:00Z');
    expect(ampliarCaducidad(new Date('2027-03-03T00:00:00Z'), hoy).toISOString()).toBe('2027-06-03T00:00:00.000Z');
    expect(ampliarCaducidad(new Date('2026-12-01T00:00:00Z'), hoy).toISOString()).toBe('2027-04-10T00:00:00.000Z');
  });

  it('dice si está vigente, caducado o anulado', () => {
    const hoy = new Date('2027-01-10T00:00:00Z');
    expect(estadoEnlace({ caducaAt: new Date('2027-02-01'), anuladoAt: null }, hoy)).toBe('vigente');
    expect(estadoEnlace({ caducaAt: new Date('2027-01-01'), anuladoAt: null }, hoy)).toBe('caducado');
    expect(estadoEnlace({ caducaAt: new Date('2027-02-01'), anuladoAt: new Date() }, hoy)).toBe('anulado');
  });

  it('solo acepta tokens con la forma de los suyos', () => {
    expect(esTokenCobro(`cob_${'a'.repeat(32)}`)).toBe(true);
    expect(esTokenCobro('cob_corto')).toBe(false);
    expect(esTokenCobro(`tok_${'a'.repeat(32)}`)).toBe(false);
    expect(esTokenCobro(`cob_${'a'.repeat(31)}/`)).toBe(false);
  });

  it('lee la foto guardada y rechaza lo que no tiene su forma', () => {
    expect(leerInforme(JSON.parse(JSON.stringify(INFORME)))?.alumnos).toHaveLength(5);
    expect(leerInforme(null)).toBeNull();
    expect(leerInforme({ version: 2 })).toBeNull();
  });
});
