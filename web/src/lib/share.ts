import { formatEstimacion, formatNum, formatPct } from './format';
import { descripcionCorta } from './textos';
import type { Data, Filtros, Resultado } from './types';

export const URL_CORTA = 'awsthyn.github.io/solteros-rosario';
export const PNG_ANCHO = 1080;
export const PNG_ALTO = 1920;
export const PNG_NOMBRE = 'solteros-rosario.png';

/** Número tal como se ve en pantalla: "110" o "menos de 20". */
export function numeroMostrado(r: Resultado): string {
  return r.estimacion !== null ? formatEstimacion(r.estimacion) : `menos de ${formatEstimacion(r.cotaSuperior ?? 0)}`;
}

export function textoWhatsApp(r: Resultado, f: Filtros, url: string): string {
  const desc = descripcionCorta(f);
  if (r.estimacion !== null) {
    const pct = r.pctPoblacion !== null ? formatPct(r.pctPoblacion) : '0,0';
    return `Según datos de INDEC hay ~${formatEstimacion(r.estimacion)} ${desc} en Rosario (${pct}%). Calculalo vos: ${url}`;
  }
  const cota = r.cotaSuperior ?? 0;
  const pctCota = r.nBase > 0 ? formatPct((cota / r.nBase) * 100) : '0,0';
  return `Según datos de INDEC hay menos de ${formatEstimacion(cota)} ${desc} en Rosario (menos del ${pctCota}%). Calculalo vos: ${url}`;
}

export function linkWhatsApp(r: Resultado, f: Filtros, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(textoWhatsApp(r, f, url))}`;
}

/** Filtros en lenguaje natural, una línea por filtro activo. */
export function filtrosEnPalabras(f: Filtros, data: Data): string[] {
  const ori = { het: 'heterosexuales', hom: 'homosexuales', bi: 'bisexuales' };
  const l = [`${f.sexo === 1 ? 'Varones' : 'Mujeres'} de ${f.edadMin} a ${f.edadMax} años`];
  l.push(f.ori.map((o) => ori[o]).join(', ').replace(/^./, (c) => c.toUpperCase()));
  if (f.pareja === 'sin') l.push('Sin pareja');
  if (f.ingreso > 0) {
    l.push(
      f.moneda === 'usd'
        ? `Ingreso neto > US$ ${formatNum(Math.round(f.ingreso / data.usd.ars_por_usd))} por mes`
        : `Ingreso neto > $ ${formatNum(f.ingreso)} por mes`,
    );
  }
  if (f.vivienda) l.push('Con vivienda propia');
  if (f.auto) l.push('Con auto o camioneta 2016+');
  if (f.altura > 0) l.push(`De ${(f.altura / 100).toFixed(2).replace('.', ',')} m o más`);
  if (f.hijos === 'sin') l.push('Sin hijos convivientes');
  return l;
}

/** Contenido textual de la imagen para Instagram, en orden. */
export function lineasImagen(r: Resultado, f: Filtros, data: Data) {
  return {
    numero: numeroMostrado(r),
    subtitulo: `personas en el ${data.censo.geografia}`,
    ic: r.ic90 ? `Intervalo del 90%: ${formatEstimacion(r.ic90[0])} a ${formatEstimacion(r.ic90[1])}` : null,
    pocoPrecisa: r.pocoPreciso ? 'Estimación poco precisa' : null,
    filtros: filtrosEnPalabras(f, data),
    url: URL_CORTA,
  };
}

/** Dibuja la imagen de 1080×1920 y la devuelve como PNG. */
export async function generarPNG(r: Resultado, f: Filtros, data: Data): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = PNG_ANCHO;
  c.height = PNG_ALTO;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('canvas no disponible');
  const t = lineasImagen(r, f, data);
  const fuente = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#f7f5f0';
  ctx.fillRect(0, 0, PNG_ANCHO, PNG_ALTO);
  ctx.fillStyle = '#b3261e';
  ctx.fillRect(0, 0, PNG_ANCHO, 24);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5f5a52';
  ctx.font = `600 52px ${fuente}`;
  ctx.fillText('Según datos de INDEC hay', PNG_ANCHO / 2, 360);
  ctx.fillStyle = '#1d1b18';
  let tam = 260;
  ctx.font = `800 ${tam}px ${fuente}`;
  while (ctx.measureText(t.numero).width > PNG_ANCHO - 120 && tam > 80) {
    tam -= 10;
    ctx.font = `800 ${tam}px ${fuente}`;
  }
  ctx.fillText(t.numero, PNG_ANCHO / 2, 640);
  ctx.font = `500 48px ${fuente}`;
  ctx.fillText(t.subtitulo, PNG_ANCHO / 2, 740);
  let y = 830;
  if (t.ic) {
    ctx.fillStyle = '#5f5a52';
    ctx.font = `400 42px ${fuente}`;
    ctx.fillText(t.ic, PNG_ANCHO / 2, y);
    y += 80;
  }
  if (t.pocoPrecisa) {
    ctx.fillStyle = '#fff4d6';
    ctx.fillRect(PNG_ANCHO / 2 - 300, y - 52, 600, 76);
    ctx.fillStyle = '#8a5a00';
    ctx.font = `700 40px ${fuente}`;
    ctx.fillText(t.pocoPrecisa, PNG_ANCHO / 2, y);
    y += 90;
  }
  y = Math.max(y + 40, 1080);
  ctx.fillStyle = '#1d1b18';
  ctx.font = `600 44px ${fuente}`;
  for (const linea of t.filtros) {
    ctx.fillText(linea, PNG_ANCHO / 2, y);
    y += 70;
  }
  ctx.fillStyle = '#b3261e';
  ctx.font = `700 46px ${fuente}`;
  ctx.fillText(t.url, PNG_ANCHO / 2, PNG_ALTO - 140);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('toBlob falló'))), 'image/png'));
}

export function descargar(blob: Blob, nombre = PNG_NOMBRE): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
