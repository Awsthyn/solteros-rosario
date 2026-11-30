import { formatEstimacion, redondear } from './format';
import type { Filtros, Resultado } from './types';

export const sexoPlural = (f: Filtros) => (f.sexo === 1 ? 'varones' : 'mujeres');

/** "varones de 30 a 45 años" */
export function grupoBase(f: Filtros): string {
  return `${sexoPlural(f)} de ${f.edadMin} a ${f.edadMax} años`;
}

/** Descripción corta para compartir: "varones sin pareja de 30 a 45 años". */
export function descripcionCorta(f: Filtros): string {
  return `${sexoPlural(f)}${f.pareja === 'sin' ? ' sin pareja' : ''} de ${f.edadMin} a ${f.edadMax} años`;
}

/** Extremos redondeados del IC 90% si forman un rango que vale la pena mostrar; null si no hay o colapsan. */
export function rango(r: Resultado): [number, number] | null {
  if (r.estimacion === null || !r.ic90) return null;
  const [a, b] = r.ic90.map(redondear);
  return a !== b ? [a, b] : null;
}

/**
 * Titular en lenguaje llano. El rango (IC 90%) es lo principal:
 * "entre 40 y 210"; "hasta 530" si el mínimo redondea a 0; "unos 110" si el rango colapsa o no hay IC;
 * "menos de 20" si no hay casos.
 */
export function titular(r: Resultado): string {
  if (r.estimacion === null) return `menos de ${formatEstimacion(r.cotaSuperior ?? 0)}`;
  const rg = rango(r);
  if (rg) return rg[0] === 0 ? `hasta ${formatEstimacion(rg[1])}` : `entre ${formatEstimacion(rg[0])} y ${formatEstimacion(rg[1])}`;
  return `unos ${formatEstimacion(r.estimacion)}`;
}

export const EXPLICACION_RANGO =
  'Los números salen de una encuesta, no de contar a todos. Por eso damos un mínimo y un máximo: 9 de cada 10 veces, el número real está ahí adentro.';

export const MUY_APROXIMADO = 'Número muy aproximado';

export type NivelCompetencia = 'baja' | 'media' | 'alta' | 'muy alta';

export interface Competencia {
  puntos: number;
  nivel: NivelCompetencia;
  barras: 1 | 2 | 3 | 4;
  texto: string;
}

/**
 * Puntos por filtros "buenos" (lo que mucha gente también quiere). Criterio editorial, no un dato.
 * Buscando varones: ingreso >0 / ≥ $3 M / ≥ $5 M → 1/2/3; altura >0 / ≥ 1,80 / ≥ 1,90 → 1/2/3; la edad no suma.
 * Buscando mujeres: la edad pesa más (edad máxima del rango ≤ 25 / ≤ 30 / ≤ 35 → 3/2/1); ingreso y altura → 1 como máximo.
 * En ambos: auto de cualquier año hasta desde 2016 → 1, desde 2021 → 2; casa propia y sin hijos → 1 c/u.
 */
export function puntosCompetencia(f: Filtros): number {
  const buscaMujer = f.sexo === 2;
  const ingreso = buscaMujer
    ? (f.ingreso > 0 ? 1 : 0)
    : f.ingreso >= 5_000_000 ? 3 : f.ingreso >= 3_000_000 ? 2 : f.ingreso > 0 ? 1 : 0;
  const altura = buscaMujer
    ? (f.altura > 0 ? 1 : 0)
    : f.altura >= 190 ? 3 : f.altura >= 180 ? 2 : f.altura > 0 ? 1 : 0;
  const edad = buscaMujer ? (f.edadMax <= 25 ? 3 : f.edadMax <= 30 ? 2 : f.edadMax <= 35 ? 1 : 0) : 0;
  const auto = f.auto === '2021' ? 2 : f.auto !== 'no' ? 1 : 0;
  return ingreso + altura + edad + auto + (f.vivienda ? 1 : 0) + (f.hijos === 'sin' ? 1 : 0);
}

/**
 * Aclaración que se muestra siempre: no sos la única persona buscando, y cuantos más filtros "buenos",
 * más gente compite por esas mismas personas. Niveles: 0–1 baja, 2–3 media, 4–6 alta, 7+ muy alta.
 */
export function competencia(f: Filtros): Competencia {
  const puntos = puntosCompetencia(f);
  const soloHetero = f.ori.length === 1 && f.ori[0] === 'het';
  // quién más compite, con la concordancia ya resuelta
  const r = !soloHetero
    ? { otros: 'otras personas', muchos: 'muchas otras personas', interesados: 'interesadas' }
    : f.sexo === 1
      ? { otros: 'otras mujeres', muchos: 'muchas otras mujeres', interesados: 'interesadas' }
      : { otros: 'otros varones', muchos: 'muchos otros varones', interesados: 'interesados' };
  const b = f.sexo === 1
    ? { mismos: 'estos mismos varones', buscados: 'de los más buscados' }
    : { mismos: 'estas mismas mujeres', buscados: 'de las más buscadas' };
  if (puntos <= 1) {
    return { puntos, nivel: 'baja', barras: 1, texto: `No sos la única persona buscando: siempre hay ${r.otros} ${r.interesados} en ${b.mismos}.` };
  }
  if (puntos <= 3) {
    return { puntos, nivel: 'media', barras: 2, texto: `Pedís cosas que mucha gente también quiere, así que estás compitiendo con ${r.otros} por ${b.mismos}.` };
  }
  if (puntos <= 6) {
    return { puntos, nivel: 'alta', barras: 3, texto: `Cuantas más cosas "buenas" pedís, más competencia hay: ${r.muchos} buscan justo a ${b.mismos}.` };
  }
  return { puntos, nivel: 'muy alta', barras: 4, texto: `Pediste casi todo lo que todo el mundo quiere: ${b.mismos} son ${b.buscados} y vas a competir con ${r.muchos}.` };
}
