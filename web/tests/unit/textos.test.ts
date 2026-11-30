/** Tests de textos.ts. Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { describe, expect, it } from 'vitest';
import { competencia, puntosCompetencia } from '../../src/lib/textos';
import { filtrosPorDefecto } from '../../src/lib/url';
import type { Filtros } from '../../src/lib/types';

const def = filtrosPorDefecto(3_000_000);
/** Sin ningún filtro "bueno": 0 puntos. */
const nada: Filtros = { ...def, ingreso: 0, altura: 0, vivienda: false, auto: 'no', hijos: 'any' };

describe('competencia', () => {
  it('puntos: ingreso y altura escalan 1/2/3, auto 1 (2 desde 2021), casa y sin hijos suman 1 cada uno', () => {
    // protects=la regla de puntos acordada (más salario, más altura, auto más nuevo y más requisitos = más puntos);
    // fails_when=un umbral (>0, ≥3M, ≥5M, >0, ≥180, ≥190), el auto desde 2021 o un filtro booleano suma distinto;
    // no_claim=no prueba que estos pesos reflejen la competencia real (es un criterio editorial, no un dato).
    expect(puntosCompetencia(nada)).toBe(0);
    expect(puntosCompetencia({ ...nada, ingreso: 1_000_000 })).toBe(1);
    expect(puntosCompetencia({ ...nada, ingreso: 3_000_000 })).toBe(2);
    expect(puntosCompetencia({ ...nada, ingreso: 5_000_000 })).toBe(3);
    expect(puntosCompetencia({ ...nada, altura: 170 })).toBe(1);
    expect(puntosCompetencia({ ...nada, altura: 180 })).toBe(2);
    expect(puntosCompetencia({ ...nada, altura: 190 })).toBe(3);
    expect(puntosCompetencia({ ...nada, vivienda: true, auto: '2016', hijos: 'sin' })).toBe(3);
    expect(puntosCompetencia({ ...nada, auto: 'cualquier' })).toBe(1);
    expect(puntosCompetencia({ ...nada, auto: '2021' })).toBe(2);
    expect(puntosCompetencia(def)).toBe(7);
  });

  it('buscando mujeres: la edad máxima suma 3/2/1/0 (≤25/≤30/≤35/más) e ingreso y altura suman 1 como máximo', () => {
    // protects=el criterio acordado para búsquedas de mujeres: más joven = más competencia; ingreso y altura pesan menos;
    // buscando varones la edad no suma;
    // fails_when=un corte de edad (25/26, 30/31, 35/36) suma distinto, ingreso ≥ $3 M o altura ≥ 1,80 suman más de 1
    // al buscar mujeres, o la edad suma al buscar varones;
    // no_claim=no prueba que estos pesos reflejen la competencia real (es un criterio editorial, no un dato).
    const mujer: Filtros = { ...nada, sexo: 2 };
    const pEdad = (edadMax: number) => puntosCompetencia({ ...mujer, edadMin: 18, edadMax });
    expect([pEdad(25), pEdad(26), pEdad(30), pEdad(31), pEdad(35), pEdad(36), pEdad(45)]).toEqual([3, 2, 2, 1, 1, 0, 0]);
    expect(puntosCompetencia({ ...mujer, ingreso: 5_000_000 })).toBe(1);
    expect(puntosCompetencia({ ...mujer, altura: 190 })).toBe(1);
    expect(puntosCompetencia({ ...nada, edadMin: 18, edadMax: 25 })).toBe(0);
    // defaults buscando mujer de 30 a 45: ingreso 1 + altura 1 + auto 1 + casa 1 + sin hijos 1 = 5 → alta
    expect(competencia({ ...def, sexo: 2 }).nivel).toBe('alta');
    // de 20 a 25: suma 3 por edad → 8 → muy alta
    expect(competencia({ ...def, sexo: 2, edadMin: 20, edadMax: 25 }).nivel).toBe('muy alta');
  });

  it('se muestra siempre y el nivel sube con los puntos: 0–1 baja, 2–3 media, 4–6 alta, 7+ muy alta', () => {
    // protects=la aclaración existe para cualquier búsqueda y se intensifica con más filtros "buenos";
    // fails_when=algún caso no devuelve texto, o un límite de nivel (1/2, 3/4, 6/7) cae en el nivel equivocado;
    // no_claim=no prueba el render del medidor (lo cubre el e2e).
    const nivel = (f: Filtros) => competencia(f).nivel;
    expect(nivel(nada)).toBe('baja');
    expect(nivel({ ...nada, vivienda: true })).toBe('baja');
    expect(nivel({ ...nada, ingreso: 3_000_000 })).toBe('media');
    expect(nivel({ ...nada, ingreso: 3_000_000, vivienda: true })).toBe('media');
    expect(nivel({ ...nada, ingreso: 3_000_000, altura: 180 })).toBe('alta');
    expect(nivel({ ...nada, ingreso: 5_000_000, altura: 190 })).toBe('alta');
    expect(nivel(def)).toBe('muy alta');
    expect(competencia(nada).texto.length).toBeGreaterThan(0);
    expect(competencia(def).barras).toBe(4);
  });

  it('nombra a los rivales con la concordancia correcta según a quién se busca y la orientación', () => {
    // protects=el texto dice "otras mujeres" (busca varón hetero), "otros varones" (busca mujer hetero), "otras personas" (gay/bi);
    // fails_when=aparece "otras varones", "otros mujeres", "interesadas" con varones, o "mujeres" al buscar varones gay;
    // no_claim=ninguno más allá de protects.
    expect(competencia(def).texto).toBe(
      'Pediste casi todo lo que todo el mundo quiere: estos mismos varones son de los más buscados y vas a competir con muchas otras mujeres.',
    );
    expect(competencia({ ...nada, sexo: 2 }).texto).toBe(
      'No sos la única persona buscando: siempre hay otros varones interesados en estas mismas mujeres.',
    );
    expect(competencia({ ...def, sexo: 2, edadMin: 20, edadMax: 25 }).texto).toContain(
      'estas mismas mujeres son de las más buscadas y vas a competir con muchos otros varones',
    );
    expect(competencia({ ...def, ori: ['hom'] }).texto).toContain('muchas otras personas');
    expect(competencia({ ...nada, ingreso: 3_000_000, ori: ['het', 'bi'] }).texto).toBe(
      'Pedís cosas que mucha gente también quiere, así que estás compitiendo con otras personas por estos mismos varones.',
    );
  });
});
