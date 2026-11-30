/** Esquema v1 de web/public/data/data.json (ver epic #1). */
export interface Rango { p: number; min: number; max: number }
export interface AlturaSexo { media: number; sd: number; se_media: number }
export interface PAuto { p: number; se: number }

export interface Data {
  version: 1;
  generado: string;
  ipc: { serie: string; ultimo_mes: string; valor: number; valor_2026_10: number };
  usd: { fuente: string; fecha: string; ars_por_usd: number };
  eph: {
    trimestres: string[];
    n_hogares: number;
    reg: {
      hogar: number[]; sexo: number[]; edad: number[]; conyugal: number[]; jefe_conyuge: number[];
      propietario: number[]; hijos_conv: number[]; ingreso: number[]; quintil: number[];
      pondera: number[]; pondii: number[];
    };
  };
  censo: { geografia: string; anio: number; poblacion: { '1': number[]; '2': number[] } };
  altura: { fuente: string; '1': AlturaSexo; '2': AlturaSexo };
  orientacion: { fuente: string; het: Rango; hom: Rango; bi: Rango };
  vehiculo: {
    metodo: 'engho_quintil' | 'fijo';
    p_auto: PAuto[];
    p_auto_fijo: PAuto | null;
    /** Fracción del parque con modelo desde ese año ("cualquier" = 1: solo pide tener auto). */
    p_modelo: Record<ModeloDesde, Rango>;
    fuentes: string[];
  };
}

/** Filtro de vehículo: 'no' = me da igual; si no, tener auto o camioneta modelo desde ese año. */
export type AutoFiltro = 'no' | 'cualquier' | '2006' | '2011' | '2016' | '2021';
export type ModeloDesde = Exclude<AutoFiltro, 'no'>;
export const MODELOS_DESDE: ModeloDesde[] = ['cualquier', '2006', '2011', '2016', '2021'];

export type Sexo = 1 | 2;
export type Orientacion = 'het' | 'hom' | 'bi';

export interface Filtros {
  sexo: Sexo;
  ori: Orientacion[];
  edadMin: number;
  edadMax: number;
  pareja: 'sin' | 'any';
  /** Umbral de ingreso neto mensual en ARS de hoy; 0 = sin filtro. */
  ingreso: number;
  moneda: 'ars' | 'usd';
  vivienda: boolean;
  auto: AutoFiltro;
  /** Altura mínima en cm; 0 = sin filtro. */
  altura: number;
  hijos: 'sin' | 'any';
}

export interface Resultado {
  estimacion: number | null;
  cotaSuperior: number | null;
  ic90: [number, number] | null;
  cv: number | null;
  pocoPreciso: boolean;
  pctPoblacion: number | null;
  unoDeCada: number | null;
  nBase: number;
  nMuestra: number;
  nCasos: number;
}
