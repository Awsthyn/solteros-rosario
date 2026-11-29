import { formatEstimacion, formatNum, formatPct, redondear } from '../lib/format';
import { competencia, EXPLICACION_RANGO, MUY_APROXIMADO, rango, sexoPlural, titular } from '../lib/textos';
import type { Data, Filtros, Resultado as R } from '../lib/types';

interface Props {
  resultado: R;
  filtros: Filtros;
  data: Data;
}

/** Barra del rango sobre una escala que arranca en 0, con un punto en el valor más probable. */
function BarraRango({ ic, punto }: { ic: [number, number]; punto: number }) {
  const [a, b] = ic;
  const max = Math.max(b, punto) * 1.15 || 1;
  const pos = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  return (
    <div class="barra" aria-hidden="true">
      <div class="barra-pista">
        <div class="barra-rango" style={{ left: pos(a), width: `calc(${pos(b)} - ${pos(a)})` }} />
        <div class="barra-punto" style={{ left: pos(punto) }} />
      </div>
      <div class="barra-etiquetas">
        <span style={{ left: pos(a) }}>{formatEstimacion(a)}</span>
        <span style={{ left: pos(b) }}>{formatEstimacion(b)}</span>
      </div>
    </div>
  );
}

export function Resultado({ resultado: r, filtros: f, data }: Props) {
  const plural = sexoPlural(f);
  const rg = rango(r);
  const hayRango = rg !== null;
  const comp = competencia(f);
  return (
    <section class="resultado" aria-live="polite" data-testid="resultado">
      <p class="antetitulo">Con todo lo que pediste, en Rosario hay</p>
      <p class="titular" data-testid="ic90">{titular(r)}</p>
      <p class="quienes">{plural} así</p>

      {hayRango && (
        <>
          <BarraRango ic={rg} punto={redondear(r.estimacion!)} />
          <p class="probable">
            Lo más probable: <strong data-testid="numero">{formatEstimacion(r.estimacion!)}</strong>
          </p>
        </>
      )}
      {r.estimacion !== null && !hayRango && (
        <p class="probable">
          Lo más probable: <strong data-testid="numero">{formatEstimacion(r.estimacion)}</strong>
        </p>
      )}
      {r.estimacion === null && (
        <p class="probable">
          <span class="oculto" data-testid="numero">menos de {formatEstimacion(r.cotaSuperior ?? 0)}</span>
          Nadie de la encuesta cumple todo junto: entre {formatNum(r.nMuestra)} {plural} encuestados de esa edad, ninguno.
          Por eso solo podemos decir que son pocos.
        </p>
      )}

      <p class="por-que">
        <strong>¿Por qué un rango?</strong> {EXPLICACION_RANGO}
      </p>

      {r.pocoPreciso && (
        <div class="ojo" data-testid="poco-preciso" title="El coeficiente de variación supera el 33,3%">
          <strong>{MUY_APROXIMADO}</strong>
          <span>
            Con tantos filtros quedan pocas personas de la encuesta que cumplen todo. Tomalo como una idea, no como un dato exacto.
          </span>
        </div>
      )}

      <div class="competencia" data-testid="competencia" data-nivel={comp.nivel}>
        <div class="competencia-cabeza">
          <strong>Competencia: {comp.nivel}</strong>
          <span class="medidor" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => <span key={i} class={i <= comp.barras ? 'llena' : ''} />)}
          </span>
        </div>
        <span>{comp.texto}</span>
      </div>

      {r.pctPoblacion !== null && (
        <p class="pct" data-testid="pct">
          {r.unoDeCada !== null ? (
            <>
              Es <strong>1 de cada {formatNum(r.unoDeCada)}</strong> {plural} de {f.edadMin} a {f.edadMax} años ({formatPct(r.pctPoblacion)}%).
            </>
          ) : (
            <>Son el {formatPct(r.pctPoblacion)}% de los {plural} de {f.edadMin} a {f.edadMax} años.</>
          )}
        </p>
      )}

      <p class="casos" data-testid="casos">
        {data.censo.geografia.charAt(0).toUpperCase() + data.censo.geografia.slice(1)}, población {data.censo.anio}
      </p>
    </section>
  );
}
