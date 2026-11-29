/** Tests de share.ts. Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { describe, expect, it } from 'vitest';
import { linkWhatsApp, lineasImagen, textoWhatsApp } from '../../src/lib/share';
import { filtrosPorDefecto, parseFiltros, serializeFiltros } from '../../src/lib/url';
import type { Resultado } from '../../src/lib/types';
import { fixture } from './fixture';

const base: Resultado = {
  estimacion: 1234, cotaSuperior: null, ic90: [800, 1900], cv: 0.2, pocoPreciso: false,
  pctPoblacion: 0.76, unoDeCada: 131, nBase: 162331, nMuestra: 1180, nCasos: 40,
};

describe('share', () => {
  it('texto de WhatsApp: número redondeado, % y URL con todos los filtros codificada', () => {
    // protects=criterio 1 de #5: el link lleva la URL actual con los 9 filtros y, al abrirla, se reconstruyen los mismos filtros;
    // fails_when=la URL no se codifica (los & cortarían el texto) o se pierde algún parámetro;
    // no_claim=no prueba la publicación real en WhatsApp.
    const f = { ...filtrosPorDefecto(3_000_000), edadMin: 28 };
    const url = `https://awsthyn.github.io/solteros-rosario/?${serializeFiltros(f)}`;
    const texto = textoWhatsApp(base, f, url);
    expect(texto).toBe(`Según datos de INDEC hay ~1.200 varones sin pareja de 28 a 45 años en Rosario (0,8%). Calculalo vos: ${url}`);
    const link = linkWhatsApp(base, f, url);
    expect(link.startsWith('https://wa.me/?text=')).toBe(true);
    expect(link).not.toContain('&edad');
    const decodificado = decodeURIComponent(link.slice('https://wa.me/?text='.length));
    const urlEnTexto = decodificado.slice(decodificado.indexOf('https://awsthyn'));
    expect(parseFiltros(new URL(urlEnTexto).search, 3_000_000)).toEqual(f);
  });

  it('caso sin casos (estimacion null): "menos de X" en el texto y en la imagen', () => {
    // protects=criterio 2 de #5 (contenido) y texto de WhatsApp con null; fails_when=aparece "~0", "null" o NaN;
    // no_claim=no prueba el dibujo del canvas (lo cubre el E2E de tamaño).
    const r: Resultado = { ...base, estimacion: null, cotaSuperior: 23, ic90: null, cv: null, pctPoblacion: null, unoDeCada: null };
    const f = filtrosPorDefecto(3_000_000);
    const texto = textoWhatsApp(r, f, 'https://x/');
    expect(texto).toContain('hay menos de 20 varones sin pareja de 30 a 45 años en Rosario (menos del 0,0%)');
    expect(texto).not.toMatch(/null|NaN|~/);
    const img = lineasImagen(r, f, fixture());
    expect(img.numero).toBe('menos de 20');
    expect(img.ic).toBeNull();
  });

  it('la imagen usa el mismo redondeo que la pantalla e incluye IC, "poco precisa" y los filtros', () => {
    // protects=criterio 2 de #5: el PNG lleva el número redondeado igual que en pantalla, el IC, la etiqueta y los filtros;
    // fails_when=la imagen muestra el número sin redondear o se omite un filtro activo; no_claim=no prueba la legibilidad visual.
    const img = lineasImagen({ ...base, pocoPreciso: true }, filtrosPorDefecto(3_000_000), fixture());
    expect(img.numero).toBe('1.200');
    expect(img.ic).toBe('Intervalo del 90%: 800 a 1.900');
    expect(img.pocoPrecisa).toBe('Estimación poco precisa');
    expect(img.filtros).toEqual([
      'Varones de 30 a 45 años', 'Heterosexuales', 'Sin pareja', 'Ingreso neto > $ 3.000.000 por mes',
      'Con vivienda propia', 'Con auto o camioneta 2016+', 'De 1,80 m o más', 'Sin hijos convivientes',
    ]);
    expect(img.url).toBe('awsthyn.github.io/solteros-rosario');
  });
});
