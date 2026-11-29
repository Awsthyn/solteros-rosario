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
