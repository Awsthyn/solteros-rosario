/** Tests de share.ts. Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { describe, expect, it } from 'vitest';
import { linkWhatsApp, lineasImagen, textoWhatsApp } from '../../src/lib/share';
import { titular } from '../../src/lib/textos';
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
    expect(texto).toBe(
      `En Rosario hay entre 800 y 1.900 varones sin pareja de 28 a 45 años como los que busco (según datos del INDEC, lo más probable unos 1.200). Hacé tu cuenta: ${url}`,
    );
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
    expect(texto).toContain('En Rosario hay menos de 20 varones sin pareja de 30 a 45 años como los que busco (según datos del INDEC)');
    expect(texto).not.toMatch(/null|NaN|~/);
    const img = lineasImagen(r, f, fixture());
    expect(img.numero).toBe('menos de 20');
    expect(img.ic).toBeNull();
  });

  it('la imagen usa el mismo titular (rango redondeado) que la pantalla e incluye el más probable, el aviso y los filtros', () => {
    // protects=criterio 2 de #5 con el rediseño: el PNG lleva el rango redondeado igual que el titular en pantalla,
    // el valor más probable, la etiqueta "Número muy aproximado" y los filtros;
    // fails_when=la imagen muestra números sin redondear, otro texto que la pantalla, o se omite un filtro activo;
    // no_claim=no prueba la legibilidad visual.
    const img = lineasImagen({ ...base, pocoPreciso: true }, filtrosPorDefecto(3_000_000), fixture());
    expect(img.numero).toBe(titular({ ...base, pocoPreciso: true }));
    expect(img.numero).toBe('entre 800 y 1.900');
    expect(img.ic).toBe('Lo más probable: 1.200');
    expect(img.pocoPrecisa).toBe('Número muy aproximado');
    expect(img.filtros).toEqual([
      'Varones de 30 a 45 años', 'Heterosexuales', 'Sin pareja', 'Que gane más de $ 3.000.000 por mes',
      'Con casa propia', 'Con auto o camioneta 2016 o más nuevo', 'De 1,80 m o más', 'Sin hijos que vivan con él',
    ]);
    expect(img.url).toBe('awsthyn.github.io/solteros-rosario');
  });

  it('titular: rango cuando los extremos redondeados difieren, "hasta B" si el mínimo es 0, "unos X" cuando colapsan o no hay IC', () => {
    // protects=el titular nunca muestra "entre 110 y 110", "entre 0 y B" ni un rango vacío;
    // fails_when=un IC que redondea a un mismo valor se muestra como rango, un mínimo 0 se muestra como "entre 0",
    // o falta el IC y el titular queda vacío;
    // no_claim=no prueba el cálculo del IC (lo cubre estimate.test.ts).
    expect(titular(base)).toBe('entre 800 y 1.900');
    expect(titular({ ...base, estimacion: 112, ic90: [108, 114] })).toBe('unos 110');
    expect(titular({ ...base, ic90: null })).toBe('unos 1.200');
    expect(titular({ ...base, estimacion: 180, ic90: [2, 527] })).toBe('hasta 530');
    expect(titular({ ...base, estimacion: null, cotaSuperior: 23 })).toBe('menos de 20');
  });
});
