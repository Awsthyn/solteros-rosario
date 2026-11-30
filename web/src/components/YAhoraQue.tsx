import { competencia } from '../lib/textos';
import type { Filtros } from '../lib/types';

/** Se muestra con competencia alta o muy alta: señales de alguien con muchas opciones que no se compromete. */
export function mostrarYAhoraQue(f: Filtros): boolean {
  const nivel = competencia(f).nivel;
  return nivel === 'alta' || nivel === 'muy alta';
}

export function YAhoraQue({ filtros: f }: { filtros: Filtros }) {
  if (!mostrarYAhoraQue(f)) return null;
  const el = f.sexo === 1 ? 'él' : 'ella';
  const lo = f.sexo === 1 ? 'lo' : 'la';
  const desaparecido = f.sexo === 1 ? 'desaparecido' : 'desaparecida';
  const interesado = f.sexo === 1 ? 'interesado' : 'interesada';
  return (
    <details class="y-ahora" data-testid="y-ahora">
      <summary>
        <span class="y-ahora-titulo">¿Y ahora qué?</span>
        <span class="y-ahora-bajada">Señales de alguien con muchas opciones que no se compromete</span>
      </summary>
      <div class="y-ahora-cuerpo">
        <p>
          Ninguna de estas señales prueba nada por sí sola: muestran poca disponibilidad, que puede tener muchas causas
          (o simplemente que no está {interesado}). Lo que cuenta es el patrón y cuánto dura.
        </p>
        <ul>
          <li><strong>Contacto intermitente:</strong> muy presente una semana, {desaparecido} la siguiente, y vuelve como si nada.</li>
          <li><strong>Planes vagos o de último momento:</strong> "hablamos esta semana", casi nunca un día y una hora, y cancela fácil.</li>
          <li><strong>Ghosting:</strong> deja de contestar sin explicación, o contesta cada vez más tarde y con menos.</li>
          <li><strong>Esquiva hablar de qué son:</strong> lo toma en chiste o dice "no me gustan las etiquetas", y no cambia con el tiempo.</li>
          <li><strong>Nada de su vida cotidiana:</strong> ni amigos ni planes a más de una semana; siempre {lo} ves en el mismo contexto.</li>
          <li><strong>Poca responsabilidad afectiva:</strong> no explica ausencias ni se disculpa. Probá decirle que algo te molestó: si minimiza o desaparece, ahí tenés la respuesta.</li>
          <li><strong>El esfuerzo es desparejo:</strong> vos iniciás las charlas, organizás las salidas y sostenés el contacto.</li>
        </ul>
        <p class="y-ahora-cierre">
          <strong>Lo que marca la diferencia es la constancia.</strong> Alguien muy {f.sexo === 1 ? 'buscado' : 'buscada'} que quiere
          algo serio contesta en tiempos razonables, cumple los planes, te hace lugar en su semana y te dice claro qué busca.
          Si con {el} pasa eso, que tenga opciones no es un problema.
        </p>
      </div>
    </details>
  );
}
