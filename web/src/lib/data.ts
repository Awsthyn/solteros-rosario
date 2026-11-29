import type { Data } from './types';

export const DATA_URL = `${import.meta.env.BASE_URL}data/data.json`;

export async function cargarData(): Promise<Data> {
  const r = await fetch(DATA_URL, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = (await r.json()) as Data;
  if (d.version !== 1) throw new Error(`versión de datos desconocida: ${d.version}`);
  return d;
}
