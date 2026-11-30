import type { ComponentChildren } from 'preact';
import { arsAUsd, formatNum, usdAArs } from '../lib/format';
import { ALTURA_MAX, ALTURA_MIN, EDAD_MAX, EDAD_MIN } from '../lib/url';
import type { Data, Filtros as F, Orientacion } from '../lib/types';

interface Props {
  filtros: F;
  data: Data;
  onChange: (f: F) => void;
}

const METODOLOGIA = `${import.meta.env.BASE_URL}metodologia.html`;

/** Marca de dato que INDEC no mide: se estima con otra fuente. */
function Supuesto({ ancla, texto }: { ancla: string; texto: string }) {
  return (
    <a class="supuesto" href={`${METODOLOGIA}#${ancla}`} title={texto} aria-label={`Dato estimado: ${texto}`} data-testid={`supuesto-${ancla}`}>
      dato estimado
      <span class="tooltip" role="tooltip">{texto} Ver cómo lo calculamos.</span>
    </a>
  );
}

function Campo({ titulo, extra, children }: { titulo: string; extra?: ComponentChildren; children: ComponentChildren }) {
  return (
    <fieldset class="campo">
      <legend>
        <span>{titulo}</span> {extra}
      </legend>
      {children}
    </fieldset>
  );
}

function Opciones<T extends string>({ name, valor, opciones, onChange }: {
  name: string; valor: T; opciones: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div class="opciones">
      {opciones.map(([v, label]) => (
        <label key={v} class={valor === v ? 'activa' : ''}>
          <input type="radio" name={name} value={v} checked={valor === v} onChange={() => onChange(v)} />
          {label}
        </label>
      ))}
    </div>
  );
}

const SI_IGUAL: ['1' | '0', string][] = [['1', 'sí'], ['0', 'me da igual']];
const PRESETS_INGRESO = [1_000_000, 2_000_000, 3_000_000, 5_000_000];

/** "$ 3 M" o "US$ 1.900" según la moneda elegida. */
function etiquetaMonto(ars: number, moneda: F['moneda'], tasa: number): string {
  if (moneda === 'usd') return `US$ ${formatNum(Math.round(arsAUsd(ars, tasa) / 100) * 100)}`;
  return `$ ${formatNum(ars / 1_000_000)} M`;
}

const metros = (cm: number) => `${(cm / 100).toFixed(2).replace('.', ',')} m`;

export function Filtros({ filtros: f, data, onChange }: Props) {
  const set = (cambio: Partial<F>) => onChange({ ...f, ...cambio });
  const tasa = data.usd.ars_por_usd;
  const montoMostrado = f.moneda === 'usd' ? Math.round(arsAUsd(f.ingreso, tasa)) : f.ingreso;
  const oriLabel: Record<Orientacion, string> = { het: 'hetero', hom: f.sexo === 1 ? 'gay' : 'lesbiana', bi: 'bi' };
  const pronombre = f.sexo === 1 ? 'él' : 'ella';

  const setEdad = (cual: 'edadMin' | 'edadMax', txt: string) => {
    const v = Number(txt);
    if (!Number.isInteger(v) || v < EDAD_MIN || v > EDAD_MAX) return;
    const nuevo = { ...f, [cual]: v };
    if (nuevo.edadMin > nuevo.edadMax) {
      if (cual === 'edadMin') nuevo.edadMax = v;
      else nuevo.edadMin = v;
    }
    onChange(nuevo);
  };

  const toggleOri = (o: Orientacion) => {
    const tiene = f.ori.includes(o);
    if (tiene && f.ori.length === 1) return; // al menos una
    const ori = (['het', 'hom', 'bi'] as Orientacion[]).filter((x) => (x === o ? !tiene : f.ori.includes(x)));
    set({ ori });
  };

  return (
    <form class="filtros" onSubmit={(e) => e.preventDefault()} aria-label="Filtros">
      <h2>¿Cómo es la persona que buscás?</h2>

      <Campo titulo="Busco">
        <Opciones name="sexo" valor={f.sexo === 1 ? 'v' : 'm'} opciones={[['v', 'un varón'], ['m', 'una mujer']]}
          onChange={(v) => set({ sexo: v === 'v' ? 1 : 2 })} />
      </Campo>

      <Campo titulo="Orientación" extra={<Supuesto ancla="orientacion" texto={`El INDEC no pregunta esto: usamos una encuesta de ${data.orientacion.fuente}.`} />}>
        <div class="opciones">
          {(['het', 'hom', 'bi'] as Orientacion[]).map((o) => (
            <label key={o} class={f.ori.includes(o) ? 'activa' : ''}>
              <input type="checkbox" name="ori" value={o} checked={f.ori.includes(o)} onChange={() => toggleOri(o)} />
              {oriLabel[o]}
            </label>
          ))}
        </div>
      </Campo>

      <Campo titulo="Edad">
        <div class="rango">
          <label>
            entre <input type="number" name="edadMin" min={EDAD_MIN} max={EDAD_MAX} value={f.edadMin} inputMode="numeric"
              onChange={(e) => setEdad('edadMin', e.currentTarget.value)} />
          </label>
          <label>
            y <input type="number" name="edadMax" min={EDAD_MIN} max={EDAD_MAX} value={f.edadMax} inputMode="numeric"
              onChange={(e) => setEdad('edadMax', e.currentTarget.value)} />
          </label>
          <span>años</span>
        </div>
      </Campo>

      <Campo titulo="¿Sin pareja?">
        <Opciones name="pareja" valor={f.pareja} opciones={[['sin', 'sin pareja'], ['any', 'me da igual']]} onChange={(v) => set({ pareja: v })} />
      </Campo>

      <Campo titulo="Que gane al menos (por mes, en mano)">
        <div class="opciones">
          <label class={f.ingreso === 0 ? 'activa' : ''}>
            <input type="radio" name="presetIngreso" checked={f.ingreso === 0} onChange={() => set({ ingreso: 0 })} />
            me da igual
          </label>
          {PRESETS_INGRESO.map((v) => (
            <label key={v} class={f.ingreso === v ? 'activa' : ''}>
              <input type="radio" name="presetIngreso" checked={f.ingreso === v} onChange={() => set({ ingreso: v })} />
              {etiquetaMonto(v, f.moneda, tasa)}
            </label>
          ))}
        </div>
        <div class="ingreso">
          <label class="otro-monto">
            otro monto:
            <input type="number" name="ingreso" min={0} step={f.moneda === 'usd' ? 100 : 100000} value={montoMostrado} inputMode="numeric"
              aria-label={`Ingreso mínimo en ${f.moneda === 'usd' ? 'dólares' : 'pesos'}`}
              onChange={(e) => {
                const v = Number(e.currentTarget.value);
                if (!Number.isFinite(v) || v < 0) return;
                set({ ingreso: f.moneda === 'usd' ? usdAArs(v, tasa) : Math.round(v) });
              }} />
          </label>
          <Opciones name="moneda" valor={f.moneda} opciones={[['ars', 'pesos'], ['usd', 'dólares']]} onChange={(v) => set({ moneda: v })} />
        </div>
        <small>
          {f.ingreso === 0 ? 'Sin importar cuánto gane.' : `$ ${formatNum(f.ingreso)} de hoy.`} Ajustamos los sueldos de la encuesta por inflación.
          Dólar oficial: $ {formatNum(tasa)}.
        </small>
      </Campo>

      <Campo titulo="Casa propia">
        <Opciones name="vivienda" valor={f.vivienda ? '1' : '0'} opciones={SI_IGUAL} onChange={(v) => set({ vivienda: v === '1' })} />
      </Campo>

      <Campo titulo="Auto o camioneta" extra={<Supuesto ancla="vehiculo" texto="El INDEC no pregunta por el auto de cada persona: lo estimamos con otra encuesta del INDEC (ENGHo) y la antigüedad del parque automotor (AFAC 2025)." />}>
        <Opciones name="auto" valor={f.auto} onChange={(v) => set({ auto: v })} opciones={[
          ['no', 'me da igual'], ['cualquier', 'cualquier año'], ['2006', 'desde 2006'],
          ['2011', 'desde 2011'], ['2016', 'desde 2016'], ['2021', 'desde 2021'],
        ]} />
        <small>Año del modelo, o más nuevo.</small>
      </Campo>

      <Campo titulo="Que mida al menos" extra={<Supuesto ancla="altura" texto="Ni el censo ni la EPH miden la altura: usamos mediciones de la Encuesta de Factores de Riesgo 2018 en Santa Fe." />}>
        <div class="altura">
          <input type="range" name="altura" min={ALTURA_MIN} max={ALTURA_MAX} step={1} value={f.altura || 170} disabled={f.altura === 0}
            aria-label="Altura mínima en centímetros" aria-valuetext={metros(f.altura || 170)}
            onInput={(e) => set({ altura: Number(e.currentTarget.value) })} />
          <span class="altura-valor" aria-hidden="true">{f.altura === 0 ? '—' : metros(f.altura)}</span>
          <label class="check">
            <input type="checkbox" name="sinAltura" checked={f.altura === 0} onChange={(e) => set({ altura: e.currentTarget.checked ? 0 : 180 })} />
            me da igual
          </label>
        </div>
      </Campo>

      <Campo titulo="Hijos">
        <Opciones name="hijos" valor={f.hijos} opciones={[['sin', `sin hijos viviendo con ${pronombre}`], ['any', 'me da igual']]} onChange={(v) => set({ hijos: v })} />
        <small data-testid="nota-hijos">
          Puede no tener hijos, o tenerlos pero que no vivan con {pronombre}: la encuesta solo registra a los hijos que viven en el mismo hogar.
        </small>
      </Campo>
    </form>
  );
}
