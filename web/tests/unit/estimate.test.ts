/** Tests de estimate(). Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { describe, expect, it } from 'vitest';
import { estimate, pAltura } from '../../src/lib/estimate';
import { filtrosPorDefecto } from '../../src/lib/url';
import type { Filtros } from '../../src/lib/types';
import { fixture, sinFiltros } from './fixture';

// 1 − Φ(5/7), calculado aparte con 0,5·erfc((5/7)/√2) = 0,23752526...
const P_ALT_180 = 0.23752526202697652;

describe('estimate', () => {
  it('puntual con los filtros por defecto = cálculo a mano (±0,01)', () => {
    // protects=criterio 1 de #3: la fórmula N_base × Σw·F·V/Σw × P_altura × P_ori con PONDII y sin los -1;
    // fails_when=se usa PONDERA con ingreso activo, no se excluye P47T=-9, un filtro EPH no se aplica o V no depende del quintil;
    // no_claim=no prueba que los parámetros reales sean correctos.
    // A mano: base = i0,i1,i3,i4 (i2 tiene ingreso -1) con PONDII → Σw = 110+110+250+300 = 770.
    // Cumplen todo: i0 (q5, V=0,7·0,3=0,21) e i4 (q0, V=media(p_auto)·0,3=0,15). Σw·F·V = 110·0,21 + 300·0,15 = 68,1.
    const esperado = 1600 * (68.1 / 770) * P_ALT_180 * 0.9;
    const r = estimate(fixture(), filtrosPorDefecto(3_000_000));
    expect(r.estimacion).not.toBeNull();
    expect(Math.abs(r.estimacion! - esperado)).toBeLessThanOrEqual(0.01);
    expect(r.nBase).toBe(1600);
    expect(r.nMuestra).toBe(4);
    expect(r.nCasos).toBe(2);
    expect(r.pctPoblacion!).toBeCloseTo((esperado / 1600) * 100, 4);
    expect(r.unoDeCada).toBe(Math.round(1600 / esperado));
  });

  it('misma entrada → mismo ic90 en 2 corridas (semilla fija)', () => {
    // protects=criterio 2 de #3: el mismo link da el mismo resultado; fails_when=el sorteo usa Math.random o depende de estado previo;
    // no_claim=no prueba que mulberry32 dé lo mismo en todos los motores JS (sí es aritmética entera de 32 bits).
    const a = estimate(fixture(), filtrosPorDefecto(3_000_000)); // objetos de datos distintos: no comparten caché
    const b = estimate(fixture(), filtrosPorDefecto(3_000_000));
    expect(a.ic90).not.toBeNull();
    expect(a.ic90).toEqual(b.ic90);
    expect(a.cv).toBe(b.cv);
  });

  it('bootstrap por hogar: con un solo hogar las réplicas varían solo por los supuestos externos', () => {
    // protects=criterio 3 de #3: el multiplicador se sortea por hogar y se aplica a todos sus registros;
    // fails_when=el sorteo es por registro (las réplicas variarían aunque los supuestos estén fijos);
    // no_claim=no prueba la calidad estadística del intervalo.
    // (data se trata como inmutable: estimate cachea los sorteos por objeto, así que cada caso usa uno nuevo)
    const unHogar = (het: { p: number; min: number; max: number }) => {
      const d = fixture();
      d.eph.reg.hogar = [0, 0, 0, 0, 0, 0];
      d.eph.n_hogares = 1;
      d.orientacion.het = het;
      return d;
    };
    const f = { ...sinFiltros(), pareja: 'sin' as const };
    // sin supuestos que varíen (auto y altura apagados, orientación con min = max): réplicas idénticas
    const r = estimate(unHogar({ p: 0.9, min: 0.9, max: 0.9 }), f);
    expect(r.ic90![0]).toBeCloseTo(r.estimacion!, 9);
    expect(r.ic90![1]).toBeCloseTo(r.estimacion!, 9);
    expect(r.cv).toBeCloseTo(0, 12);
    // con el rango de orientación abierto, las réplicas sí varían
    expect(estimate(unHogar({ p: 0.9, min: 0.86, max: 0.94 }), f).cv!).toBeGreaterThan(0);
    // y con 3 hogares, aun con supuestos fijos, el bootstrap mueve el resultado
    const d3 = fixture();
    d3.orientacion.het = { p: 0.9, min: 0.9, max: 0.9 };
    expect(estimate(d3, f).cv!).toBeGreaterThan(0);
  });

  it('sin casos → estimacion null y "menos de X" con la fórmula del epic (±1)', () => {
    // protects=criterio 4 de #3: X = N_base × (1 − 0,1^(1/n)) × P_altura × P_ori × V̄;
    // fails_when=se muestra 0 o un número, o la cota usa n ponderado; no_claim=no prueba que la cota sea óptima.
    const f = { ...filtrosPorDefecto(3_000_000), ingreso: 50_000_000 };
    const r = estimate(fixture(), f);
    expect(r.estimacion).toBeNull();
    expect(r.ic90).toBeNull();
    expect(r.nCasos).toBe(0);
    // n = 4 (i0,i1,i3,i4); V̄ = media de V_i = (0,21 + 0,21 + 0,4·0,3 + 0,15)/4
    const vBar = (0.21 + 0.21 + 0.12 + 0.15) / 4;
    const X = 1600 * (1 - Math.pow(0.1, 1 / 4)) * P_ALT_180 * 0.9 * vBar;
    expect(Math.abs(r.cotaSuperior! - X)).toBeLessThanOrEqual(1);
  });

  it('filtro sin pareja: solo CH07 ∈ {3,4,5}', () => {
    // protects=pareja=sin excluye unidos (1) y casados (2); fails_when=i1 (unido) entra o i3 (separado) queda afuera;
    // no_claim=no prueba la codificación de CH07 en la EPH real.
    const r = estimate(fixture(), { ...sinFiltros(), pareja: 'sin' });
    // base PONDERA: 100+100+200+200+300 = 900; sin pareja: i0, i2, i3, i4 = 800
    expect(r.estimacion!).toBeCloseTo(1600 * (800 / 900) * 0.9, 9);
    expect(r.nCasos).toBe(4);
  });

  it('filtros de vivienda propia y sin hijos convivientes', () => {
    // protects=vivienda usa propietario y hijos=sin usa hijos_conv=0; fails_when=cuenta a i2 (no propietario) o a i3 (con hijos);
    // no_claim=no detecta hijos que no conviven.
    const viv = estimate(fixture(), { ...sinFiltros(), vivienda: true });
    expect(viv.estimacion!).toBeCloseTo(1600 * (700 / 900) * 0.9, 9);
    const hij = estimate(fixture(), { ...sinFiltros(), hijos: 'sin' });
    expect(hij.estimacion!).toBeCloseTo(1600 * (700 / 900) * 0.9, 9);
  });

  it('ingreso: PONDII con filtro activo, PONDERA sin filtro', () => {
    // protects=con ingreso > 0 se usa PONDII y se excluyen los -1; sin ingreso, PONDERA con todos;
    // fails_when=se mezclan los pesos o el umbral es >= en vez de >; no_claim=no prueba que P47T sea neto.
    const con = estimate(fixture(), { ...sinFiltros(), ingreso: 3_500_000 });
    // PONDII sin i2: Σw = 770; ingreso > 3.500.000 estricto: i0 (110) e i3 (250); i4 (3.500.000) queda afuera
    expect(con.estimacion!).toBeCloseTo(1600 * (360 / 770) * 0.9, 9);
    expect(con.nMuestra).toBe(4);
    const sin = estimate(fixture(), sinFiltros());
    expect(sin.estimacion!).toBeCloseTo(1600 * 0.9, 9);
    expect(sin.nMuestra).toBe(5);
  });

  it('vehículo: V = p_auto[quintil] × p_modelo, quintil 0 = promedio', () => {
    // protects=el factor de vehículo depende del quintil del registro; fails_when=se usa un p_auto único o el quintil 0 vale 0;
    // no_claim=no prueba que la tenencia de la ENGHo 2017-18 valga hoy.
    const r = estimate(fixture(), { ...sinFiltros(), auto: '2016' });
    // PONDERA: i0,i1 q5 (0,21) · 200; i2,i3 q2 (0,4·0,3 = 0,12) · 400; i4 q0 (0,15) · 300
    const num = 200 * 0.21 + 400 * 0.12 + 300 * 0.15;
    expect(r.estimacion!).toBeCloseTo(1600 * (num / 900) * 0.9, 9);
  });

  it('año de modelo: el factor escala con p_modelo del año elegido; "cualquier" usa 1 y "no" no filtra', () => {
    // protects=elegir otro año cambia solo p_modelo (2021 < 2016 < 2011 < 2006 < cualquier) y "cualquier" pide solo tener auto;
    // fails_when=todos los años dan lo mismo, "cualquier" multiplica por un p_modelo < 1, o "no" aplica algún factor;
    // no_claim=no prueba que el parque nacional represente a Rosario.
    const est = (auto: Filtros['auto']) => estimate(fixture(), { ...sinFiltros(), auto }).estimacion!;
    const e2016 = est('2016');
    expect(est('2021')).toBeCloseTo((e2016 * 0.14) / 0.3, 9);
    expect(est('2006')).toBeCloseTo((e2016 * 0.7) / 0.3, 9);
    expect(est('cualquier')).toBeCloseTo(e2016 / 0.3, 9);
    expect(est('no')).toBeGreaterThan(est('cualquier'));
    const orden = (['2021', '2016', '2011', '2006', 'cualquier', 'no'] as const).map(est);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
  });

  it('altura y orientación multiplican por P_altura y la suma de las p elegidas', () => {
    // protects=P_altura = 1 − Φ((h − media)/sd) y P_ori suma las orientaciones elegidas; altura=0 no filtra;
    // fails_when=se usa la altura del otro sexo, se ignora una orientación o altura=0 filtra;
    // no_claim=no prueba que la altura sea normal ni independiente del resto.
    expect(pAltura(180, 175, 7)).toBeCloseTo(P_ALT_180, 6);
    expect(pAltura(0, 175, 7)).toBe(1);
    const r = estimate(fixture(), { ...sinFiltros(), altura: 180, ori: ['hom', 'bi'] });
    expect(r.estimacion!).toBeCloseTo(1600 * P_ALT_180 * 0.07, 3);
  });

  it('cv > 0,333 → pocoPreciso', () => {
    // protects=criterio 5 de #3 (parte lógica): la etiqueta se activa con cv > 0,333;
    // fails_when=el umbral es otro o se compara contra el IC; no_claim=la parte visual la cubre el E2E.
    const r = estimate(fixture(), filtrosPorDefecto(3_000_000));
    expect(r.cv).not.toBeNull();
    expect(r.pocoPreciso).toBe(r.cv! > 0.333);
    expect(r.cv!).toBeGreaterThan(0.333); // 2 casos en 3 hogares: muy imprecisa
    expect(r.pocoPreciso).toBe(true);
    const amplia = estimate(fixture(), sinFiltros());
    expect(amplia.pocoPreciso).toBe(false);
  });
});
