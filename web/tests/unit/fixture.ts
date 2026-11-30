import type { Data, Filtros } from '../../src/lib/types';
import { filtrosPorDefecto } from '../../src/lib/url';

/**
 * Fixture fijo: 6 registros en 3 hogares (esquema v1).
 * Censo: 100 personas por edad simple y sexo → N_base(varón, 30-45) = 1.600.
 */
export function fixture(): Data {
  return {
    version: 1,
    generado: '2026-11-29T00:00:00Z',
    ipc: { serie: '148.3_INIVELNAL_DICI_M_26', ultimo_mes: '2026-10', valor: 12785.93, valor_2026_10: 12785.93 },
    usd: { fuente: 'BCRA Monetarias var 4', fecha: '2026-11-27', ars_por_usd: 1600 },
    eph: {
      trimestres: ['2024-T3', '2024-T4', '2025-T1', '2025-T2', '2025-T3', '2025-T4', '2026-T1', '2026-T2'],
      n_hogares: 3,
      reg: {
        //            i0         i1         i2       i3         i4         i5 (mujer)
        hogar:        [0,        0,         1,       1,         2,         2],
        sexo:         [1,        1,         1,       1,         1,         2],
        edad:         [35,       40,        31,      33,        44,        35],
        conyugal:     [5,        1,         5,       3,         4,         5],
        jefe_conyuge: [1,        1,         0,       1,         1,         1],
        propietario:  [1,        1,         0,       1,         1,         1],
        hijos_conv:   [0,        0,         0,       1,         0,         0],
        ingreso:      [4000000,  2000000,   -1,      5000000,   3500000,   9000000],
        quintil:      [5,        5,         2,       2,         0,         3],
        pondera:      [100,      100,       200,     200,       300,       150],
        pondii:       [110,      110,       0,       250,       300,       150],
      },
    },
    censo: { geografia: 'departamento Rosario', anio: 2022, poblacion: { '1': Array(111).fill(100), '2': Array(111).fill(100) } },
    altura: { fuente: 'ENFR 2018, Santa Fe, 25-59 años', '1': { media: 175, sd: 7, se_media: 0.6 }, '2': { media: 161, sd: 7, se_media: 0.5 } },
    orientacion: {
      fuente: 'Ipsos LGBT+ Pride 2023, Argentina',
      het: { p: 0.9, min: 0.86, max: 0.94 },
      hom: { p: 0.02, min: 0, max: 0.04 },
      bi: { p: 0.05, min: 0.03, max: 0.07 },
    },
    vehiculo: {
      metodo: 'engho_quintil',
      p_auto: [0.3, 0.4, 0.5, 0.6, 0.7].map((p) => ({ p, se: 0.02 })),
      p_auto_fijo: null,
      p_modelo: {
        cualquier: { p: 1, min: 1, max: 1 },
        '2006': { p: 0.7, min: 0.65, max: 0.75 },
        '2011': { p: 0.55, min: 0.5, max: 0.6 },
        '2016': { p: 0.3, min: 0.25, max: 0.35 },
        '2021': { p: 0.14, min: 0.09, max: 0.19 },
      },
      fuentes: ['ENGHo 2017-18', 'AFAC 2025'],
    },
  };
}

/** Todos los filtros apagados salvo sexo, edad (30-45) y orientación heterosexual. */
export function sinFiltros(): Filtros {
  return { ...filtrosPorDefecto(), pareja: 'any', ingreso: 0, vivienda: false, auto: 'no', altura: 0, hijos: 'any' };
}
