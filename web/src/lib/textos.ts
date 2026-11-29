import type { Filtros } from './types';

export const sexoPlural = (f: Filtros) => (f.sexo === 1 ? 'varones' : 'mujeres');

/** "varones de 30 a 45 años" */
export function grupoBase(f: Filtros): string {
  return `${sexoPlural(f)} de ${f.edadMin} a ${f.edadMax} años`;
}

/** Descripción corta para compartir: "varones sin pareja de 30 a 45 años". */
export function descripcionCorta(f: Filtros): string {
  return `${sexoPlural(f)}${f.pareja === 'sin' ? ' sin pareja' : ''} de ${f.edadMin} a ${f.edadMax} años`;
}
