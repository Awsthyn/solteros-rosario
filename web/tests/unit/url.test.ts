/** Tests de url.ts. Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { describe, expect, it } from 'vitest';
import { filtrosPorDefecto, ingresoPorDefecto, parseFiltros, serializeFiltros } from '../../src/lib/url';

describe('url', () => {
  it('ida y vuelta mantiene los 9 filtros (y la moneda)', () => {
    // protects=criterio 6 de #3: serializeFiltros(parseFiltros(s)) conserva todo;
    // fails_when=algún parámetro se pierde, se reordena el valor o cambia de tipo;
    // no_claim=no prueba que el navegador conserve la URL al compartir.
    const s = 'sexo=m&ori=hom,bi&edad=25-35&pareja=any&ingreso=1500000&moneda=usd&vivienda=0&auto=2021&altura=0&hijos=any';
    const f = parseFiltros(s);
    expect(f).toEqual({
      sexo: 2, ori: ['hom', 'bi'], edadMin: 25, edadMax: 35, pareja: 'any', ingreso: 1_500_000,
      moneda: 'usd', vivienda: false, auto: '2021', altura: 0, hijos: 'any',
    });
    expect(serializeFiltros(f)).toBe(s);
    expect(parseFiltros(serializeFiltros(filtrosPorDefecto(3_100_000)), 3_100_000)).toEqual(filtrosPorDefecto(3_100_000));
  });

  it('edad inválida (90-20, invertida, fuera de rango, texto) → valor por defecto', () => {
    // protects=un parámetro de edad inválido deja 30-45 sin error; fails_when=acepta 90-20, 10-30 o 'abc';
    // no_claim=no prueba la interfaz del rango.
    for (const e of ['90-20', '10-30', '30-90', 'abc', '30', '']) {
      const f = parseFiltros(`edad=${e}`);
      expect([f.edadMin, f.edadMax]).toEqual([30, 45]);
    }
  });

  it('altura, ingreso y orientación inválidos → valor por defecto, sin tocar los demás', () => {
    // protects=altura=abc, altura fuera de 140-210, ingreso negativo/texto y ori desconocida caen al default;
    // fails_when=se cuela NaN, un número fuera de rango o una orientación vacía; no_claim=no cubre URLs mal codificadas.
    const f = parseFiltros('altura=abc&ingreso=-5&ori=het,xyz&sexo=m', 2_900_000);
    expect(f.altura).toBe(180);
    expect(f.ingreso).toBe(2_900_000);
    expect(f.ori).toEqual(['het']);
    expect(f.sexo).toBe(2);
    expect(parseFiltros('altura=139').altura).toBe(180);
    expect(parseFiltros('altura=211').altura).toBe(180);
    expect(parseFiltros('altura=0').altura).toBe(0);
    expect(parseFiltros('ori=').ori).toEqual(['het']);
    expect(parseFiltros('ingreso=0').ingreso).toBe(0);
  });

  it('sexo, pareja, moneda, vivienda, auto e hijos inválidos → valor por defecto', () => {
    // protects=cada parámetro enumerado acepta solo sus valores; fails_when=un valor desconocido cambia el filtro;
    // no_claim=no prueba mayúsculas/minúsculas (se tratan como inválidas).
    const f = parseFiltros('sexo=x&pareja=no&moneda=eur&vivienda=si&auto=2&hijos=1');
    const d = filtrosPorDefecto();
    expect(f).toEqual(d);
  });

  it('auto: acepta no/cualquier/2006/2011/2016/2021 y los links viejos (auto=1 → 2016, auto=0 → no)', () => {
    // protects=el filtro de año de modelo se guarda en la URL y los links compartidos antes del cambio siguen funcionando;
    // fails_when=un año válido se ignora, auto=1/auto=0 dejan de reconocerse, o un año no ofrecido (2018) se acepta;
    // no_claim=ninguno más allá de protects.
    for (const a of ['no', 'cualquier', '2006', '2011', '2016', '2021'] as const) {
      expect(parseFiltros(`auto=${a}`).auto).toBe(a);
      expect(serializeFiltros({ ...filtrosPorDefecto(), auto: a })).toContain(`auto=${a}`);
    }
    expect(parseFiltros('auto=1').auto).toBe('2016');
    expect(parseFiltros('auto=0').auto).toBe('no');
    expect(parseFiltros('auto=2018').auto).toBe('2016');
  });

  it('ingreso por defecto = 3.000.000 × IPC(último)/IPC(2026-10), redondeado a 100.000', () => {
    // protects=el umbral por defecto se actualiza con la inflación; fails_when=queda fijo en 3.000.000 o no redondea;
    // no_claim=no prueba el valor real del IPC.
    expect(ingresoPorDefecto({ ipc: { serie: 's', ultimo_mes: '2026-12', valor: 13300, valor_2026_10: 12785.93 } })).toBe(3_100_000);
    expect(ingresoPorDefecto(null)).toBe(3_000_000);
  });
});
