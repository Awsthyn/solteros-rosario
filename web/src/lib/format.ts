/** Redondeo para mostrar: < 1.000 a la decena, 1.000–9.999 a la centena, ≥ 10.000 al millar. */
export function redondear(n: number): number {
  const a = Math.abs(n);
  const paso = a < 1000 ? 10 : a < 10000 ? 100 : 1000;
  return Math.round(n / paso) * paso;
}

const fmtEntero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const fmtUnDecimal = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Formato es-AR con separador de miles "." (1.234). */
export function formatNum(n: number): string {
  return fmtEntero.format(n);
}

/** Número redondeado según los tramos y formateado es-AR. */
export function formatEstimacion(n: number): string {
  return formatNum(redondear(n));
}

export function formatPct(p: number): string {
  return fmtUnDecimal.format(p);
}

export function arsAUsd(ars: number, arsPorUsd: number): number {
  return ars / arsPorUsd;
}

export function usdAArs(usd: number, arsPorUsd: number): number {
  return Math.round(usd * arsPorUsd);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2027-01" → "enero 2027". */
export function formatMes(aaaamm: string): string {
  const [a, m] = aaaamm.split('-').map(Number);
  return MESES[m - 1] ? `${MESES[m - 1]} ${a}` : aaaamm;
}
