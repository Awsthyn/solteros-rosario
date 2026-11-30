/**
 * Modelo de estimación del epic #1:
 *
 *   Estimación = N_base(sexo, edad)                       Censo 2022
 *              × Σ w_i·F_i·V_i / Σ w_i                     EPH, 8 trimestres, Gran Rosario
 *              × P_altura(sexo, h_min)                     ENFR 2018, Santa Fe
 *              × P_orientación(orientaciones elegidas)     Ipsos 2023
 *
 * Incertidumbre: R = 500 réplicas con mulberry32(20221). Bootstrap de Poisson por hogar (CODUSU)
 * + sorteo de los supuestos externos. Función pura: la misma entrada da siempre la misma salida.
 */
import { mulberry32, normal, poisson, uniforme } from './rng';
import type { Data, Filtros, ModeloDesde, Orientacion, Resultado, Sexo } from './types';

export const R = 500;
export const SEMILLA = 20221;
export const UMBRAL_POCO_PRECISO = 0.333;
const N_SLOTS = 6; // quintil 0 (sin dato) + quintiles 1..5

interface Sorteos {
  /** multiplicador de Poisson por réplica y hogar: mult[r * n_hogares + h] */
  mult: Uint8Array;
  alturaMedia: Record<Sexo, Float64Array>;
  ori: Record<Orientacion, Float64Array>;
  uModelo: Float64Array;
  /** p_auto por quintil (índice 0..4) y réplica, recortado a [0, 1] */
  pAuto: Float64Array[];
  pAutoFijo: Float64Array;
}

const cache = new WeakMap<Data, Sorteos>();

const clip01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Todos los sorteos salen de un único generador, en un orden fijo que no depende de los filtros:
 * primero la matriz réplica × hogar, después los supuestos externos de cada réplica.
 * Se calculan una vez por `data` (el resultado es determinístico, así que cachearlo no cambia nada).
 * `data` se trata como inmutable: si se modifica después de la primera llamada, la caché queda vieja.
 */
function sorteos(data: Data): Sorteos {
  const hit = cache.get(data);
  if (hit) return hit;
  const rng = mulberry32(SEMILLA);
  const nh = data.eph.n_hogares;
  const mult = new Uint8Array(R * nh);
  for (let i = 0; i < mult.length; i++) mult[i] = poisson(rng, 1);
  const s: Sorteos = {
    mult,
    alturaMedia: { 1: new Float64Array(R), 2: new Float64Array(R) },
    ori: { het: new Float64Array(R), hom: new Float64Array(R), bi: new Float64Array(R) },
    uModelo: new Float64Array(R),
    pAuto: [0, 1, 2, 3, 4].map(() => new Float64Array(R)),
    pAutoFijo: new Float64Array(R),
  };
  const v = data.vehiculo;
  for (let r = 0; r < R; r++) {
    for (const sx of [1, 2] as Sexo[]) {
      const a = data.altura[sx];
      s.alturaMedia[sx][r] = normal(rng, a.media, a.se_media);
    }
    for (const o of ['het', 'hom', 'bi'] as Orientacion[]) {
      const b = data.orientacion[o];
      s.ori[o][r] = uniforme(rng, b.min, b.max);
    }
    // u ~ U(0,1) por réplica; se lleva al rango del año elegido al usarlo (misma secuencia del RNG para todos los años).
    s.uModelo[r] = uniforme(rng, 0, 1);
    for (let q = 0; q < 5; q++) {
      const pa = v.p_auto[q];
      s.pAuto[q][r] = pa ? clip01(normal(rng, pa.p, pa.se)) : 0;
    }
    s.pAutoFijo[r] = v.p_auto_fijo ? clip01(normal(rng, v.p_auto_fijo.p, v.p_auto_fijo.se)) : 0;
  }
  cache.set(data, s);
  return s;
}

/** Φ(x), función de distribución normal estándar (Abramowitz-Stegun 7.1.26, error < 1,5e-7). */
export function phi(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** P(altura ≥ h_min) con altura ~ Normal(media, sd). Sin filtro (0) vale 1. */
export function pAltura(hMin: number, media: number, sd: number): number {
  if (!hMin) return 1;
  return 1 - phi((hMin - media) / sd);
}

export function nBase(data: Data, f: Filtros): number {
  const pob = data.censo.poblacion[String(f.sexo) as '1' | '2'];
  let n = 0;
  for (let e = f.edadMin; e <= f.edadMax; e++) n += pob[e] ?? 0;
  return n;
}

/** Factor de vehículo V por quintil (slot 0 = sin dato) con los valores dados. */
function factoresV(data: Data, auto: boolean, pModelo: number, pAuto: (q: number) => number, pAutoFijo: number): Float64Array {
  const V = new Float64Array(N_SLOTS);
  if (!auto) {
    V.fill(1);
    return V;
  }
  if (data.vehiculo.metodo === 'fijo') {
    V.fill(pAutoFijo * pModelo);
    return V;
  }
  let suma = 0;
  for (let q = 1; q <= 5; q++) {
    V[q] = pAuto(q - 1) * pModelo;
    suma += V[q];
  }
  // Quintil desconocido (hogar sin IPCF): promedio de los 5 quintiles, que pesan 20% cada uno.
  V[0] = suma / 5;
  return V;
}

function percentil(ordenados: Float64Array, p: number): number {
  const pos = (ordenados.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return ordenados[lo] + (ordenados[hi] - ordenados[lo]) * (pos - lo);
}

export function estimate(data: Data, f: Filtros): Resultado {
  const reg = data.eph.reg;
  const nh = data.eph.n_hogares;
  const usaIngreso = f.ingreso > 0;
  const w = usaIngreso ? reg.pondii : reg.pondera;
  const base = nBase(data, f);
  const veh = data.vehiculo;
  const conAuto = f.auto !== 'no';
  const rangoModelo = conAuto ? veh.p_modelo[f.auto as ModeloDesde] : null;
  const pm = rangoModelo ? rangoModelo.p : 1;
  const Vc = factoresV(data, conAuto, pm, (q) => veh.p_auto[q]?.p ?? 0, veh.p_auto_fijo?.p ?? 0);

  // Agregación por hogar: denominador y numerador por quintil.
  const den = new Float64Array(nh);
  const num = new Float64Array(nh * N_SLOTS);
  const tocados: number[] = [];
  const visto = new Uint8Array(nh);
  let nMuestra = 0;
  let nCasos = 0;
  let sumaV = 0;
  const n = reg.hogar.length;
  for (let i = 0; i < n; i++) {
    if (reg.sexo[i] !== f.sexo) continue;
    const edad = reg.edad[i];
    if (edad < f.edadMin || edad > f.edadMax) continue;
    const ingreso = reg.ingreso[i];
    if (usaIngreso && ingreso < 0) continue;
    const h = reg.hogar[i];
    if (!visto[h]) {
      visto[h] = 1;
      tocados.push(h);
    }
    const q = reg.quintil[i];
    nMuestra++;
    den[h] += w[i];
    sumaV += Vc[q];
    const c = reg.conyugal[i];
    const cumple =
      (f.pareja !== 'sin' || c === 3 || c === 4 || c === 5) &&
      (!f.vivienda || reg.propietario[i] === 1) &&
      (f.hijos !== 'sin' || reg.hijos_conv[i] === 0) &&
      (!usaIngreso || ingreso > f.ingreso);
    if (cumple) {
      nCasos++;
      num[h * N_SLOTS + q] += w[i];
    }
  }

  const alt = data.altura[f.sexo];
  const pAlt = pAltura(f.altura, alt.media, alt.sd);
  let pOri = 0;
  for (const o of f.ori) pOri += data.orientacion[o].p;

  const comunes = { nBase: base, nMuestra, nCasos };

  if (nCasos === 0) {
    const factor = nMuestra > 0 ? 1 - Math.pow(0.1, 1 / nMuestra) : 1;
    const vBar = nMuestra > 0 ? sumaV / nMuestra : conAuto ? Vc[0] : 1;
    return {
      estimacion: null,
      cotaSuperior: base * factor * pAlt * pOri * vBar,
      ic90: null,
      cv: null,
      pocoPreciso: false,
      pctPoblacion: null,
      unoDeCada: null,
      ...comunes,
    };
  }

  let D = 0;
  let N = 0;
  for (const h of tocados) {
    D += den[h];
    for (let q = 0; q < N_SLOTS; q++) N += num[h * N_SLOTS + q] * Vc[q];
  }
  const estimacion = base * (N / D) * pAlt * pOri;

  // Réplicas. Si en una réplica todos los hogares de la base salen con multiplicador 0, el cociente
  // no está definido y esa réplica se descarta (con la base real no pasa; con un solo hogar, ~37%).
  const s = sorteos(data);
  const reps: number[] = [];
  const Nq = new Float64Array(N_SLOTS);
  for (let r = 0; r < R; r++) {
    let Dr = 0;
    Nq.fill(0);
    const off = r * nh;
    for (const h of tocados) {
      const m = s.mult[off + h];
      if (m === 0) continue;
      Dr += m * den[h];
      const o = h * N_SLOTS;
      for (let q = 0; q < N_SLOTS; q++) Nq[q] += m * num[o + q];
    }
    if (Dr <= 0) continue;
    const pModeloR = rangoModelo ? rangoModelo.min + (rangoModelo.max - rangoModelo.min) * s.uModelo[r] : 1;
    const Vr = factoresV(data, conAuto, pModeloR, (q) => s.pAuto[q][r], s.pAutoFijo[r]);
    let Nr = 0;
    for (let q = 0; q < N_SLOTS; q++) Nr += Nq[q] * Vr[q];
    let pOriR = 0;
    for (const o of f.ori) pOriR += s.ori[o][r];
    const pAltR = pAltura(f.altura, s.alturaMedia[f.sexo][r], alt.sd);
    reps.push(base * (Nr / Dr) * pAltR * pOriR);
  }

  const k = reps.length;
  let media = 0;
  for (const x of reps) media += x;
  media /= k;
  let ss = 0;
  for (const x of reps) ss += (x - media) ** 2;
  const sd = k > 1 ? Math.sqrt(ss / (k - 1)) : 0;
  const ordenados = Float64Array.from(reps).sort();
  const cv = estimacion > 0 ? sd / estimacion : null;

  return {
    estimacion,
    cotaSuperior: null,
    ic90: k > 0 ? [percentil(ordenados, 0.05), percentil(ordenados, 0.95)] : null,
    cv,
    pocoPreciso: cv !== null && cv > UMBRAL_POCO_PRECISO,
    pctPoblacion: base > 0 ? (estimacion / base) * 100 : null,
    unoDeCada: estimacion > 0 ? Math.round(base / estimacion) : null,
    ...comunes,
  };
}
