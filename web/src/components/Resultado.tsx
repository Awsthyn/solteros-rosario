import { formatEstimacion, formatNum, formatPct } from '../lib/format';
import { grupoBase, sexoPlural } from '../lib/textos';
import type { Data, Filtros, Resultado as R } from '../lib/types';

interface Props {
  resultado: R;
  filtros: Filtros;
  data: Data;
}

export function Resultado({ resultado: r, filtros: f, data }: Props) {
  const singular = f.sexo === 1 ? 'varones' : 'mujeres';
  return (
    <section class="resultado" aria-live="polite" data-testid="resultado">
      <p class="numero" data-testid="numero">
        {r.estimacion !== null ? formatEstimacion(r.estimacion) : `menos de ${formatEstimacion(r.cotaSuperior ?? 0)}`}
      </p>
      <p class="donde">personas en el {data.censo.geografia} <span class="nota">(población {data.censo.anio})</span></p>
      {r.pocoPreciso && (
        <p class="etiqueta-calidad" data-testid="poco-preciso" title="El coeficiente de variación supera el 33,3%">
          Estimación poco precisa
        </p>
      )}
      {r.ic90 && (
        <p class="ic" data-testid="ic90">
          Intervalo del 90%: entre {formatEstimacion(r.ic90[0])} y {formatEstimacion(r.ic90[1])}
        </p>
      )}
      {r.pctPoblacion !== null && (
        <p class="pct" data-testid="pct">
          {formatPct(r.pctPoblacion)}% de los {formatNum(r.nBase)} {grupoBase(f)}
          {r.unoDeCada !== null && (
            <>
              <br />1 de cada {formatNum(r.unoDeCada)} {singular} de {f.edadMin} a {f.edadMax} años
            </>
          )}
        </p>
      )}
      {r.estimacion === null && (
        <p class="pct">
          Ningún caso de la encuesta cumple todos los filtros entre {formatNum(r.nMuestra)} {sexoPlural(f)} encuestados de esa edad.
        </p>
      )}
      <p class="casos" data-testid="casos">Basado en {formatNum(r.nCasos)} casos de la encuesta</p>
    </section>
  );
}
