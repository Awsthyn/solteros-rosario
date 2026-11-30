import { MODELOS_DESDE } from './types';
import type { AutoFiltro, Data, Filtros, Orientacion } from './types';

export const EDAD_MIN = 18;
export const EDAD_MAX = 80;
export const ALTURA_MIN = 140;
export const ALTURA_MAX = 210;
export const INGRESO_BASE = 3_000_000;

/** Umbral por defecto: 3.000.000 × IPC(último)/IPC(2026-10), redondeado a 100.000. */
export function ingresoPorDefecto(data?: Pick<Data, 'ipc'> | null): number {
  if (!data) return INGRESO_BASE;
  return Math.round((INGRESO_BASE * data.ipc.valor) / data.ipc.valor_2026_10 / 100_000) * 100_000;
}

export function filtrosPorDefecto(ingreso = INGRESO_BASE): Filtros {
  return {
    sexo: 1,
    ori: ['het'],
    edadMin: 30,
    edadMax: 45,
    pareja: 'sin',
    ingreso,
    moneda: 'ars',
    vivienda: true,
    auto: '2016',
    altura: 180,
    hijos: 'sin',
  };
}

const ORIS: Orientacion[] = ['het', 'hom', 'bi'];
const entero = (s: string | null) => (s !== null && /^\d+$/.test(s) ? Number(s) : null);

/** Lee los filtros de la query string. Un parámetro inválido deja ese filtro en su valor por defecto, sin error. */
export function parseFiltros(search: string, ingresoDefecto = INGRESO_BASE): Filtros {
  const q = new URLSearchParams(search);
  const f = filtrosPorDefecto(ingresoDefecto);

  const sexo = q.get('sexo');
  if (sexo === 'v') f.sexo = 1;
  else if (sexo === 'm') f.sexo = 2;

  const ori = q.get('ori');
  if (ori !== null) {
    const partes = ori.split(',');
    if (partes.length > 0 && partes.every((p) => (ORIS as string[]).includes(p))) {
      f.ori = ORIS.filter((o) => partes.includes(o));
    }
  }

  const edad = q.get('edad');
  const m = edad?.match(/^(\d+)-(\d+)$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a >= EDAD_MIN && b <= EDAD_MAX && a <= b) {
      f.edadMin = a;
      f.edadMax = b;
    }
  }

  const pareja = q.get('pareja');
  if (pareja === 'sin' || pareja === 'any') f.pareja = pareja;

  const ingreso = entero(q.get('ingreso'));
  if (ingreso !== null) f.ingreso = ingreso;

  const moneda = q.get('moneda');
  if (moneda === 'ars' || moneda === 'usd') f.moneda = moneda;

  const vivienda = q.get('vivienda');
  if (vivienda === '1' || vivienda === '0') f.vivienda = vivienda === '1';

  // auto=no|cualquier|2006|2011|2016|2021; links viejos: auto=1 → 2016, auto=0 → no.
  const auto = q.get('auto');
  if (auto === '1') f.auto = '2016';
  else if (auto === '0') f.auto = 'no';
  else if (auto === 'no' || (MODELOS_DESDE as string[]).includes(auto ?? '')) f.auto = auto as AutoFiltro;

  const altura = entero(q.get('altura'));
  if (altura !== null && (altura === 0 || (altura >= ALTURA_MIN && altura <= ALTURA_MAX))) f.altura = altura;

  const hijos = q.get('hijos');
  if (hijos === 'sin' || hijos === 'any') f.hijos = hijos;

  return f;
}

/** Serializa los filtros (sin el "?"). El ingreso siempre va en ARS. */
export function serializeFiltros(f: Filtros): string {
  const q = new URLSearchParams();
  q.set('sexo', f.sexo === 1 ? 'v' : 'm');
  q.set('ori', f.ori.join(','));
  q.set('edad', `${f.edadMin}-${f.edadMax}`);
  q.set('pareja', f.pareja);
  q.set('ingreso', String(Math.max(0, Math.round(f.ingreso))));
  q.set('moneda', f.moneda);
  q.set('vivienda', f.vivienda ? '1' : '0');
  q.set('auto', f.auto);
  q.set('altura', String(f.altura));
  q.set('hijos', f.hijos);
  return q.toString().replace(/%2C/g, ',');
}
