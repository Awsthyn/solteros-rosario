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

function Supuesto({ ancla, texto }: { ancla: string; texto: string }) {
  return (
    <a class="supuesto" href={`${METODOLOGIA}#${ancla}`} title={texto} aria-label={`Supuesto: ${texto}`} data-testid={`supuesto-${ancla}`}>
      supuesto
      <span class="tooltip" role="tooltip">{texto} Ver metodología.</span>
    </a>
  );
}

function Campo({ titulo, extra, children }: { titulo: string; extra?: ComponentChildren; children: ComponentChildren }) {
  return (
    <fieldset class="campo">
      <legend>
        {titulo} {extra}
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

const ORI_LABEL: Record<Orientacion, string> = { het: 'heterosexual', hom: 'homosexual', bi: 'bisexual' };

export function Filtros({ filtros: f, data, onChange }: Props) {
  const set = (cambio: Partial<F>) => onChange({ ...f, ...cambio });
  const tasa = data.usd.ars_por_usd;
  const montoMostrado = f.moneda === 'usd' ? Math.round(arsAUsd(f.ingreso, tasa)) : f.ingreso;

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
      <Campo titulo="Busco">
        <Opciones name="sexo" valor={f.sexo === 1 ? 'v' : 'm'} opciones={[['v', 'varón'], ['m', 'mujer']]}
          onChange={(v) => set({ sexo: v === 'v' ? 1 : 2 })} />
      </Campo>

      <Campo titulo="Orientación" extra={<Supuesto ancla="orientacion" texto={`Dato de ${data.orientacion.fuente}: INDEC no pregunta orientación sexual.`} />}>
        <div class="opciones">
          {(['het', 'hom', 'bi'] as Orientacion[]).map((o) => (
            <label key={o} class={f.ori.includes(o) ? 'activa' : ''}>
              <input type="checkbox" name="ori" value={o} checked={f.ori.includes(o)} onChange={() => toggleOri(o)} />
              {ORI_LABEL[o]}
            </label>
          ))}
        </div>
      </Campo>

      <Campo titulo="Edad">
        <div class="rango">
          <label>
            de <input type="number" name="edadMin" min={EDAD_MIN} max={EDAD_MAX} value={f.edadMin}
              onChange={(e) => setEdad('edadMin', e.currentTarget.value)} />
          </label>
          <label>
            a <input type="number" name="edadMax" min={EDAD_MIN} max={EDAD_MAX} value={f.edadMax}
              onChange={(e) => setEdad('edadMax', e.currentTarget.value)} />
          </label>
          <span>años</span>
        </div>
      </Campo>

      <Campo titulo="Pareja">
        <Opciones name="pareja" valor={f.pareja} opciones={[['sin', 'sin pareja'], ['any', 'indistinto']]} onChange={(v) => set({ pareja: v })} />
      </Campo>

      <Campo titulo="Ingreso neto mensual mínimo">
        <div class="ingreso">
          <input type="number" name="ingreso" min={0} step={f.moneda === 'usd' ? 100 : 100000} value={montoMostrado}
            aria-label={`Ingreso mínimo en ${f.moneda === 'usd' ? 'dólares' : 'pesos'}`}
            onChange={(e) => {
              const v = Number(e.currentTarget.value);
              if (!Number.isFinite(v) || v < 0) return;
              set({ ingreso: f.moneda === 'usd' ? usdAArs(v, tasa) : Math.round(v) });
            }} />
          <Opciones name="moneda" valor={f.moneda} opciones={[['ars', 'ARS'], ['usd', 'USD']]} onChange={(v) => set({ moneda: v })} />
        </div>
        <small>
          {f.ingreso === 0 ? 'Sin filtro de ingreso (0 = sin filtro).' : `$ ${formatNum(f.ingreso)} de hoy`}
          {' '}· Dólar oficial BCRA $ {formatNum(tasa)} ({data.usd.fecha})
        </small>
      </Campo>

      <Campo titulo="Vivienda propia">
        <Opciones name="vivienda" valor={f.vivienda ? '1' : '0'} opciones={[['1', 'sí'], ['0', 'indistinto']]} onChange={(v) => set({ vivienda: v === '1' })} />
      </Campo>

      <Campo titulo="Auto o camioneta 2016+" extra={<Supuesto ancla="vehiculo" texto="INDEC no mide el auto por persona: se estima con la ENGHo 2017-18 y el parque automotor de AFAC." />}>
        <Opciones name="auto" valor={f.auto ? '1' : '0'} opciones={[['1', 'sí'], ['0', 'indistinto']]} onChange={(v) => set({ auto: v === '1' })} />
      </Campo>

      <Campo titulo="Altura mínima" extra={<Supuesto ancla="altura" texto={`Altura medida de la ${data.altura.fuente}: ni el censo ni la EPH miden altura.`} />}>
        <div class="rango">
          <input type="number" name="altura" min={ALTURA_MIN} max={ALTURA_MAX} value={f.altura || ''} disabled={f.altura === 0}
            aria-label="Altura mínima en centímetros"
            onChange={(e) => {
              const v = Number(e.currentTarget.value);
              if (Number.isInteger(v) && v >= ALTURA_MIN && v <= ALTURA_MAX) set({ altura: v });
            }} />
          <span>cm</span>
          <label>
            <input type="checkbox" name="sinAltura" checked={f.altura === 0} onChange={(e) => set({ altura: e.currentTarget.checked ? 0 : 180 })} />
            sin filtro
          </label>
        </div>
      </Campo>

      <Campo titulo="Hijos">
        <Opciones name="hijos" valor={f.hijos} opciones={[['sin', 'sin hijos convivientes'], ['any', 'indistinto']]} onChange={(v) => set({ hijos: v })} />
      </Campo>
    </form>
  );
}
