import { useCallback, useEffect, useState } from 'preact/hooks';
import { Compartir } from './components/Compartir';
import { Filtros } from './components/Filtros';
import { Resultado } from './components/Resultado';
import { cargarData } from './lib/data';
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

  return (
    <main class="app">
      <header>
        <h1>¿Cuántos hay?</h1>
        <p class="bajada">Cuántas personas de Rosario cumplen lo que buscás, según datos de INDEC y fuentes citadas.</p>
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
          <div>
            <Resultado resultado={estado.resultado} filtros={estado.filtros} data={estado.data} />
            <Compartir resultado={estado.resultado} filtros={estado.filtros} data={estado.data} />
          </div>
          <Filtros filtros={estado.filtros} data={estado.data} onChange={(f) => setEstado(calcular(estado.data, f))} />
        </div>
      )}
      <footer>
        <a href={`${import.meta.env.BASE_URL}metodologia.html`}>Metodología y fuentes</a>
        {estado.tipo === 'listo' && <span> · Datos actualizados con IPC de {estado.data.ipc.ultimo_mes}</span>}
      </footer>
    </main>
  );
}
