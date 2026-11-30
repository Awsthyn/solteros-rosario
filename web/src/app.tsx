import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { MUY_APROXIMADO, sexoPlural, titular } from './lib/textos';
import { Compartir } from './components/Compartir';
import { Filtros } from './components/Filtros';
import { Resultado } from './components/Resultado';
import { YAhoraQue } from './components/YAhoraQue';
import { cargarData } from './lib/data';
import { formatMes } from './lib/format';
import { estimate } from './lib/estimate';
import { ingresoPorDefecto, parseFiltros, serializeFiltros } from './lib/url';
import type { Data, Filtros as F, Resultado as R } from './lib/types';

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'listo'; data: Data; filtros: F; resultado: R };

/** estimate → history.replaceState → render (el render lo dispara el setState). */
function calcular(data: Data, filtros: F): Estado {
  performance.mark('estimate-inicio');
  const resultado = estimate(data, filtros);
  performance.measure('estimate', 'estimate-inicio');
  history.replaceState(null, '', `${location.pathname}?${serializeFiltros(filtros)}`);
  return { tipo: 'listo', data, filtros, resultado };
}

export function App() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });

  const cargar = useCallback(() => {
    setEstado({ tipo: 'cargando' });
    cargarData()
      .then((data) => setEstado(calcular(data, parseFiltros(location.search, ingresoPorDefecto(data)))))
      .catch(() => setEstado({ tipo: 'error' }));
  }, []);

  useEffect(cargar, [cargar]);

  // En celular el resultado queda debajo de los filtros: mientras no está en pantalla, una barrita fija muestra el titular.
  const refResultado = useRef<HTMLDivElement>(null);
  const [resultadoVisible, setResultadoVisible] = useState(true);
  useEffect(() => {
    const el = refResultado.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setResultadoVisible(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [estado.tipo]);

  return (
    <main class="app">
      <header>
        <p class="eyebrow">Rosario · con datos del INDEC</p>
        <h1>¿Cuántos hay?</h1>
        <p class="bajada">Elegí cómo es la persona que buscás y te decimos cuántas así hay en Rosario. Sin vueltas y con datos reales.</p>
      </header>
      {estado.tipo === 'cargando' && (
        <div class="skeleton" data-testid="skeleton" aria-busy="true" aria-label="Cargando datos">
          <div class="sk sk-numero" />
          <div class="sk sk-linea" />
          <div class="sk sk-linea corta" />
        </div>
      )}
      {estado.tipo === 'error' && (
        <div class="error" role="alert" data-testid="error">
          <p>No pudimos cargar los datos</p>
          <button type="button" onClick={cargar}>Reintentar</button>
        </div>
      )}
      {estado.tipo === 'listo' && (
        <div class="layout">
          {/* Primero los filtros (en celular, lo que se ve al entrar); el resultado después / a la derecha en escritorio. */}
          <Filtros filtros={estado.filtros} data={estado.data} onChange={(f) => setEstado(calcular(estado.data, f))} />
          <div class="columna-resultado">
            <div ref={refResultado} id="resultado">
              <Resultado resultado={estado.resultado} filtros={estado.filtros} data={estado.data} />
            </div>
            <YAhoraQue filtros={estado.filtros} />
            <Compartir resultado={estado.resultado} filtros={estado.filtros} data={estado.data} />
          </div>
        </div>
      )}
      {estado.tipo === 'listo' && !resultadoVisible && (
        <button type="button" class="mini" aria-hidden="true" tabIndex={-1} data-testid="mini"
          onClick={() => refResultado.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          <span class="mini-titular">{titular(estado.resultado)}</span> {sexoPlural(estado.filtros)} así
          {estado.resultado.pocoPreciso && <span class="mini-ojo" title={MUY_APROXIMADO}>⚠</span>}
          <span class="mini-ver">ver ↓</span>
        </button>
      )}
      <footer>
        <a href={`${import.meta.env.BASE_URL}metodologia.html`}>¿De dónde salen estos números?</a>
        {estado.tipo === 'listo' && <span> · Sueldos actualizados a {formatMes(estado.data.ipc.ultimo_mes)}</span>}
        <p class="autoria" data-testid="autoria">Hecho por Agustín Wagner</p>
      </footer>
    </main>
  );
}
