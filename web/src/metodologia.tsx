import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { cargarData } from './lib/data';
import { formatMes, formatNum } from './lib/format';
import { R } from './lib/estimate';
import type { Data } from './lib/types';
import './styles.css';

const pct = (x: number) => `${formatNum(Math.round(x * 1000) / 10)}%`;
const pct1 = (x: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(x * 100) + '%';

function Pagina({ d }: { d: Data }) {
  const v = d.vehiculo;
  const o = d.orientacion;
  const t = d.eph.trimestres;
  return (
    <>
      <section id="que-estima">
        <h2>1. Qué estima el sitio</h2>
        <p>
          La calculadora estima cuántas personas del {d.censo.geografia} cumplen los filtros elegidos. Parte de la
          cantidad de personas de ese sexo y rango de edad que contó el Censo {d.censo.anio}. Esa cantidad se multiplica
          por la proporción de personas de ese sexo y edad que, en la Encuesta Permanente de Hogares (EPH) de Gran
          Rosario, cumplen los filtros de pareja, vivienda, hijos, ingreso y auto. Después se multiplica por la
          proporción que supera la altura elegida (ENFR 2018) y por la proporción con la orientación elegida (Ipsos 2023).
        </p>
        <div class="formula">
          {'Estimación = población del censo (sexo, edad)\n' +
            '           × proporción ponderada en la EPH que cumple pareja, vivienda, hijos, ingreso y auto\n' +
            '           × proporción con altura ≥ la elegida (ENFR 2018)\n' +
            '           × proporción con la orientación elegida (Ipsos 2023)'}
        </div>
        <p>
          El ingreso de la EPH se lleva a pesos de hoy con el IPC de INDEC (último mes: <strong data-testid="ipc-mes">{formatMes(d.ipc.ultimo_mes)}</strong>).
          El monto en dólares usa el dólar oficial minorista del BCRA del <span data-testid="usd-fecha">{d.usd.fecha}</span> ($ {formatNum(d.usd.ars_por_usd)}).
        </p>
      </section>

      <section id="fuentes">
        <h2>2. Fuentes</h2>
        <table>
          <thead>
            <tr><th>Fuente</th><th>Fecha de los datos</th><th>Geografía</th><th>Variables usadas</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><a href="https://redatam.indec.gob.ar/binarg/RpWebEngine.exe/Portal?BASE=CPV2022&lang=ESP">INDEC, Censo 2022 (REDATAM)</a></td>
              <td>{d.censo.anio}</td>
              <td data-testid="censo-geografia">{d.censo.geografia}</td>
              <td>Sexo registrado al nacer × edad simple (viviendas particulares y colectivas)</td>
            </tr>
            <tr>
              <td><a href="https://www.indec.gob.ar/indec/web/Institucional-Indec-BasesDeDatos">INDEC, Encuesta Permanente de Hogares</a></td>
              <td data-testid="eph-trimestres">{t.join(', ')}</td>
              <td>Gran Rosario (aglomerado 4)</td>
              <td>CH04 sexo, CH06 edad, CH07 estado conyugal, CH03 relación de parentesco, II7 tenencia de la vivienda, P47T ingreso total individual, IPCF ingreso per cápita familiar, PONDERA, PONDII, PONDIH</td>
            </tr>
            <tr>
              <td><a href="https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26&format=json">INDEC, IPC nacional (datos.gob.ar, serie {d.ipc.serie})</a></td>
              <td>{formatMes(d.ipc.ultimo_mes)}</td>
              <td>Total país</td>
              <td>Nivel general, índice mensual</td>
            </tr>
            <tr>
              <td><a href="https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/4">BCRA, {d.usd.fuente}</a></td>
              <td>{d.usd.fecha}</td>
              <td>—</td>
              <td>Tipo de cambio minorista vendedor</td>
            </tr>
            <tr>
              <td><a href="https://www.indec.gob.ar/ftp/cuadros/menusuperior/enfr/ENFR2018_baseusuario.zip">INDEC, Encuesta Nacional de Factores de Riesgo 2018</a></td>
              <td>2018</td>
              <td data-testid="altura-fuente">{d.altura.fuente}</td>
              <td>bima07 altura medida, bhch03 sexo, bhch04 edad, wf2p y sus réplicas</td>
            </tr>
            <tr>
              <td><a href="https://www.indec.gob.ar/ftp/cuadros/menusuperior/engho/engho2017_18_manual_uso_bases.pdf">INDEC, ENGHo 2017-18</a> y <a href="https://autoblog.com.ar/wp-content/uploads/2026/04/AFAC_INFORME_FLOTACIRCULANTE_2025.pdf">AFAC, flota circulante 2025</a></td>
              <td>2017-18 y 2025</td>
              <td>Región Pampeana y total país</td>
              <td>
                <ul data-testid="vehiculo-fuentes">{v.fuentes.map((f) => <li key={f}>{f}</li>)}</ul>
              </td>
            </tr>
            <tr>
              <td><a href="https://www.ipsos.com/sites/default/files/ct/news/documents/2023-05/Ipsos%20LGBT%2B%20Pride%202023%20Global%20Survey%20Report%20-%20rev.pdf">Ipsos, LGBT+ Pride 2023</a></td>
              <td>2023</td>
              <td data-testid="orientacion-fuente">{o.fuente}</td>
              <td>Orientación sexual declarada (encuesta online, 16 a 74 años)</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section id="intervalo">
        <h2>3. Cómo se calcula el intervalo</h2>
        <p>
          El número que se muestra es la estimación con los pesos completos de la EPH y los supuestos en su valor
          central. Para medir cuánto puede variar, el navegador genera {R} réplicas con un generador pseudoaleatorio de
          semilla fija, así que el mismo link da el mismo resultado en cualquier dispositivo.
        </p>
        <ul>
          <li>
            <strong>Bootstrap por hogar:</strong> en cada réplica, cada hogar de la EPH recibe un multiplicador al azar
            (Poisson de media 1) que se aplica a todas sus personas y en todos los trimestres en que aparece. Así se
            tiene en cuenta que un mismo hogar se encuesta varias veces (esquema de rotación 2-2-2).
          </li>
          <li>
            <strong>Supuestos externos:</strong> en cada réplica también se sortean la altura media (normal con su error
            estándar), la proporción de cada orientación (uniforme entre su mínimo y su máximo), la proporción del parque
            desde el año de modelo elegido (uniforme entre su mínimo y su máximo, ±5 puntos) y la tenencia de auto por
            quintil (normal con su error estándar).
          </li>
          <li>El intervalo del 90% va del percentil 5 al percentil 95 de las réplicas.</li>
          <li>
            <strong>"Estimación poco precisa"</strong> aparece cuando el coeficiente de variación (desvío de las réplicas
            dividido por la estimación) supera el 33,3%. Suele pasar cuando quedan pocos casos de la encuesta.
          </li>
          <li>
            Si ningún caso de la encuesta cumple todos los filtros, se muestra "menos de X": la cota superior al 90% de
            una proporción cuando se observaron 0 casos en n.
          </li>
        </ul>
        <p>
          La EPH no publica estratos ni conglomerados, así que este intervalo es una aproximación y no un error estándar
          exacto.
        </p>
      </section>

      <section id="limitaciones">
        <h2>4. Limitaciones</h2>
        <div class="limitacion" id="geografia">
          <h3>Proporciones del aglomerado aplicadas al {d.censo.geografia}</h3>
          <p>
            La EPH representa al aglomerado Gran Rosario, no a una jurisdicción. Las proporciones del aglomerado se
            aplican a la población del {d.censo.geografia}, que es la unidad más chica en la que el REDATAM online de
            INDEC permite cortar sexo × edad simple (no hay corte por municipio).
          </p>
        </div>
        <div class="limitacion" id="poblacion">
          <h3>Población de {d.censo.anio}</h3>
          <p>La población es la del Censo {d.censo.anio}; no se proyecta al año actual.</p>
        </div>
        <div class="limitacion" id="ingreso">
          <h3>P47T tomado como ingreso neto</h3>
          <p>
            Se usa el ingreso total individual declarado (P47T), que la EPH releva como monto percibido en el mes. Se
            asume que equivale al ingreso neto de bolsillo. Las personas que no declararon ingreso se excluyen cuando el
            filtro de ingreso está activo, y se usa el peso que INDEC corrige por esa no respuesta (PONDII).
          </p>
        </div>
        <div class="limitacion" id="hijos">
          <h3>Solo hijos convivientes</h3>
          <p>
            La EPH solo permite ver hijos que viven en el mismo hogar. Por eso "sin hijos viviendo con él/ella" incluye a
            quien no tiene hijos y también a quien los tiene pero viven en otro hogar (algo frecuente en personas
            separadas). Para quien no es jefe ni cónyuge (por ejemplo, alguien que vive con sus padres) se asume que no
            tiene hijos convivientes.
          </p>
        </div>
        <div class="limitacion" id="vivienda">
          <h3>Vivienda propia solo para jefe o cónyuge</h3>
          <p>
            Se considera dueño a quien es jefe o cónyuge de un hogar propietario de la vivienda y el terreno (o solo de la
            vivienda). Un hijo adulto que vive en la casa de sus padres no cuenta como dueño.
          </p>
        </div>
        <div class="limitacion" id="altura">
          <h3>Altura de 2018 en Santa Fe</h3>
          <p>
            La altura sale de la medición de la {d.altura.fuente}: media {formatNum(d.altura['1'].media)} cm (desvío{' '}
            {formatNum(d.altura['1'].sd)}) en varones y {formatNum(d.altura['2'].media)} cm (desvío {formatNum(d.altura['2'].sd)}) en
            mujeres. Se asume una distribución normal y que la altura es independiente del resto de los filtros.
          </p>
        </div>
        <div class="limitacion" id="vehiculo">
          <h3>Vehículo: ENGHo 2017-18 combinada con el parque nacional</h3>
          <p>
            Ni el censo ni la EPH preguntan por autos. La probabilidad de que el hogar tenga auto sale de la ENGHo 2017-18
            (región Pampeana) según el quintil de ingreso per cápita del hogar:{' '}
            {v.metodo === 'engho_quintil'
              ? v.p_auto.map((q, i) => `quintil ${i + 1}: ${pct(q.p)}`).join(', ')
              : `${pct(v.p_auto_fijo?.p ?? 0)} para todos los hogares`}
            . Se multiplica por la proporción del parque automotor nacional con modelo desde el año elegido (AFAC 2025):{' '}
            <span data-testid="p-modelo">
              {(['2006', '2011', '2016', '2021'] as const).map((a) => `desde ${a}: ${pct1(v.p_modelo[a].p)}`).join(', ')}
            </span>
            ; con "cualquier año" solo se pide tener auto. El informe agrupa el parque en tramos de 5 años, por eso solo se
            puede elegir el año de inicio de cada tramo. La ENGHo mide autos del hogar, no de la persona, y el parque es
            nacional e incluye vehículos comerciales.
          </p>
        </div>
        <div class="limitacion" id="orientacion">
          <h3>Orientación: encuesta online de Ipsos, sin datos por sexo</h3>
          <p>
            INDEC no pregunta orientación sexual. Se usa {o.fuente}: heterosexual {pct1(o.het.p)} (rango {pct1(o.het.min)}–{pct1(o.het.max)}),
            homosexual {pct1(o.hom.p)} ({pct1(o.hom.min)}–{pct1(o.hom.max)}), bisexual {pct1(o.bi.p)} ({pct1(o.bi.min)}–{pct1(o.bi.max)}).
            Es una encuesta online de unas 500 personas, más urbana y educada que el promedio, y no separa por sexo. Ipsos
            no publica el porcentaje heterosexual por país: se usa el complemento del total LGB+ publicado, que incluye a
            quienes prefirieron no responder.
          </p>
        </div>
        <div class="limitacion" id="independencia">
          <h3>Independencia entre altura, orientación y el resto</h3>
          <p>
            Altura, orientación y el resto de los filtros se combinan multiplicando proporciones, como si fueran
            independientes entre sí. Si, por ejemplo, la altura se relaciona con el ingreso, el resultado tiene un sesgo
            que el intervalo no captura.
          </p>
        </div>
      </section>

      <section id="actualizacion">
        <h2>5. Última actualización</h2>
        <p>
          Datos generados el <span data-testid="generado">{d.generado.slice(0, 10)}</span>, con IPC hasta{' '}
          <strong>{formatMes(d.ipc.ultimo_mes)}</strong>. Se actualizan automáticamente una vez por mes.
        </p>
      </section>
    </>
  );
}

function Metodologia() {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  const cargar = () => {
    setError(false);
    cargarData().then(setD).catch(() => setError(true));
  };
  useEffect(cargar, []);
  useEffect(() => {
    // con el contenido ya renderizado, respetar el ancla de la URL (#altura, #vehiculo, #orientacion)
    if (d && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [d]);
  return (
    <main class="metodologia">
      <p><a href={import.meta.env.BASE_URL}>← Volver a la calculadora</a></p>
      <h1>Metodología y fuentes</h1>
      {error && (
        <div class="error" role="alert">
          <p>No pudimos cargar los datos</p>
          <button type="button" onClick={cargar}>Reintentar</button>
        </div>
      )}
      {!d && !error && <div class="skeleton" aria-busy="true"><div class="sk" /><div class="sk" /><div class="sk corta" /></div>}
      {d && <Pagina d={d} />}
      {typeof document !== 'undefined' && document.querySelector('script[data-cf-beacon]') && (
        <section id="visitas">
          <h2>Visitas al sitio</h2>
          <p>
            Contamos cuántas personas visitan el sitio con Cloudflare Web Analytics, que no usa cookies.
            El cálculo del resultado se hace en tu navegador.
          </p>
        </section>
      )}
      <footer><p class="autoria" data-testid="autoria">Hecho por Agustín Wagner</p></footer>
    </main>
  );
}

render(<Metodologia />, document.getElementById('app')!);
