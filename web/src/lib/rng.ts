/** Generador pseudoaleatorio con semilla fija: el mismo link da el mismo resultado en cualquier dispositivo. */
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Poisson(lambda) por el método de Knuth (adecuado para lambda chico, como 1). */
export function poisson(rng: Rng, lambda = 1): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L);
  return k - 1;
}

/** Normal por Box-Muller. */
export function normal(rng: Rng, media = 0, sd = 1): number {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return media + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function uniforme(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}
