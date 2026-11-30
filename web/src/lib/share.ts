import { formatEstimacion, formatNum } from './format';
import { descripcionCorta, MUY_APROXIMADO, rango, sexoPlural, titular } from './textos';
import type { Data, Filtros, Resultado } from './types';

export const URL_CORTA = 'awsthyn.github.io/solteros-rosario';
export const PNG_ANCHO = 1080;
export const PNG_ALTO = 1920;
export const PNG_NOMBRE = 'solteros-rosario.png';

/** Número tal como se ve en pantalla: "110" o "menos de 20". */
export function numeroMostrado(r: Resultado): string {
  return r.estimacion !== null ? formatEstimacion(r.estimacion) : `menos de ${formatEstimacion(r.cotaSuperior ?? 0)}`;
}

/** "En Rosario hay entre 40 y 210 varones sin pareja de 30 a 45 años como los que busco (…). Hacé tu cuenta: URL" */
export function textoWhatsApp(r: Resultado, f: Filtros, url: string): string {
  const desc = descripcionCorta(f);
  const probable = r.estimacion !== null && rango(r) ? `, lo más probable unos ${formatEstimacion(r.estimacion)}` : '';
  return `En Rosario hay ${titular(r)} ${desc} como los que busco (según datos del INDEC${probable}). Hacé tu cuenta: ${url}`;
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
        ? `Que gane más de US$ ${formatNum(Math.round(f.ingreso / data.usd.ars_por_usd))} por mes`
        : `Que gane más de $ ${formatNum(f.ingreso)} por mes`,
    );
  }
  if (f.vivienda) l.push('Con casa propia');
  if (f.auto === 'cualquier') l.push('Con auto o camioneta');
  else if (f.auto !== 'no') l.push(`Con auto o camioneta ${f.auto} o más nuevo`);
  if (f.altura > 0) l.push(`De ${(f.altura / 100).toFixed(2).replace('.', ',')} m o más`);
  if (f.hijos === 'sin') l.push('Sin hijos viviendo con ' + (f.sexo === 1 ? 'él' : 'ella'));
  return l;
}

/** Contenido textual de la imagen para Instagram, en orden. */
export function lineasImagen(r: Resultado, f: Filtros, data: Data) {
  return {
    numero: titular(r),
    subtitulo: `${sexoPlural(f)} así en Rosario`,
    ic: r.estimacion !== null && rango(r) ? `Lo más probable: ${formatEstimacion(r.estimacion)}` : null,
    pocoPrecisa: r.pocoPreciso ? MUY_APROXIMADO : null,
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
  const cuerpo = '"Figtree", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const titulos = '"Bricolage Grotesque", system-ui, sans-serif';
  if (document.fonts?.ready) await document.fonts.ready;
  const cx = PNG_ANCHO / 2;
  ctx.fillStyle = '#2b1b3d';
  ctx.fillRect(0, 0, PNG_ANCHO, PNG_ALTO);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7e';
  ctx.font = `700 40px ${cuerpo}`;
  ctx.fillText('¿CUÁNTOS HAY?', cx, 300);
  ctx.fillStyle = '#d9c8e6';
  ctx.font = `600 54px ${cuerpo}`;
  ctx.fillText('En Rosario hay', cx, 440);
  ctx.fillStyle = '#ffb547';
  let tam = 200;
  ctx.font = `800 ${tam}px ${titulos}`;
  while (ctx.measureText(t.numero).width > PNG_ANCHO - 120 && tam > 70) {
    tam -= 8;
    ctx.font = `800 ${tam}px ${titulos}`;
  }
  ctx.fillText(t.numero, cx, 640);
  ctx.fillStyle = '#fff6ec';
  ctx.font = `600 64px ${titulos}`;
  ctx.fillText(t.subtitulo, cx, 750);
  let y = 850;
  if (t.ic) {
    ctx.fillStyle = '#d9c8e6';
    ctx.font = `400 44px ${cuerpo}`;
    ctx.fillText(t.ic, cx, y);
    y += 90;
  }
  if (t.pocoPrecisa) {
    ctx.fillStyle = '#fff0c7';
    ctx.beginPath();
    ctx.roundRect?.(cx - 330, y - 56, 660, 84, 42);
    if (!ctx.roundRect) ctx.rect(cx - 330, y - 56, 660, 84);
    ctx.fill();
    ctx.fillStyle = '#8a4b00';
    ctx.font = `700 42px ${cuerpo}`;
    ctx.fillText(`⚠ ${t.pocoPrecisa}`, cx, y);
    y += 100;
  }
  y = Math.max(y + 40, 1090);
  ctx.fillStyle = '#fff6ec';
  ctx.font = `600 44px ${cuerpo}`;
  for (const linea of t.filtros) {
    ctx.fillText(linea, cx, y);
    y += 70;
  }
  ctx.fillStyle = '#d9c8e6';
  ctx.font = `400 36px ${cuerpo}`;
  ctx.fillText('Hacé tu cuenta en', cx, PNG_ALTO - 200);
  ctx.fillStyle = '#ff8a7e';
  ctx.font = `700 46px ${cuerpo}`;
  ctx.fillText(t.url, cx, PNG_ALTO - 140);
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
