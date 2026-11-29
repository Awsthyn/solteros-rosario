/** Tests de format.ts. Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { describe, expect, it } from 'vitest';
import { arsAUsd, formatEstimacion, formatMes, formatNum, formatPct, redondear, usdAArs } from '../../src/lib/format';

describe('format', () => {
  it('redondeo en los 3 tramos', () => {
    // protects=< 1.000 a la decena, 1.000-9.999 a la centena, ≥ 10.000 al millar;
    // fails_when=un tramo usa otro paso o el corte está corrido; no_claim=no prueba el redondeo del IC (usa la misma función).
    expect(redondear(4)).toBe(0);
    expect(redondear(996)).toBe(1000);
    expect(redondear(994)).toBe(990);
    expect(redondear(1049)).toBe(1000);
    expect(redondear(1050)).toBe(1100);
    expect(redondear(9_949)).toBe(9_900);
    expect(redondear(12_499)).toBe(12_000);
    expect(redondear(12_500)).toBe(13_000);
  });

  it('formato es-AR con punto de miles y coma decimal', () => {
    // protects=1.234 y 12,3 (es-AR); fails_when=se usa el formato en-US (1,234 / 12.3);
    // no_claim=depende de que el motor JS tenga datos ICU de es-AR (Node y Chrome los traen).
    expect(formatNum(1234567)).toBe('1.234.567');
    expect(formatEstimacion(12_345)).toBe('12.000');
    expect(formatPct(12.345)).toBe('12,3');
    expect(formatMes('2027-01')).toBe('enero 2027');
  });

  it('conversión ARS ⇄ USD con el tipo de cambio del BCRA', () => {
    // protects=USD = ARS / ars_por_usd y la vuelta redondea a pesos enteros (criterio 9 de #3);
    // fails_when=se multiplica en vez de dividir o la vuelta deja decimales; no_claim=no prueba la cotización real.
    expect(arsAUsd(3_200_000, 1600)).toBe(2000);
    expect(usdAArs(2000.4, 1600)).toBe(3_200_640);
  });
});
