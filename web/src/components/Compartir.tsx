import { useState } from 'preact/hooks';
import { descargar, generarPNG, linkWhatsApp, PNG_NOMBRE, textoWhatsApp } from '../lib/share';
import type { Data, Filtros, Resultado } from '../lib/types';

interface Props {
  resultado: Resultado;
  filtros: Filtros;
  data: Data;
}

export function Compartir({ resultado, filtros, data }: Props) {
  const [aviso, setAviso] = useState<string | null>(null);
  const urlActual = () => location.href;
  const puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const instagram = async () => {
    try {
      descargar(await generarPNG(resultado, filtros, data));
      setAviso('Imagen descargada: subila a tu historia de Instagram');
    } catch {
      setAviso('No pudimos generar la imagen');
    }
  };

  const compartir = async () => {
    const url = urlActual();
    const text = textoWhatsApp(resultado, filtros, url);
    try {
      const file = new File([await generarPNG(resultado, filtros, data)], PNG_NOMBRE, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, url });
      else await navigator.share({ text, url });
    } catch {
      // el usuario canceló o el navegador rechazó el archivo: no hay nada que avisar
    }
  };

  return (
    <section class="compartir" aria-label="Compartir">
      <h2>Mandáselo a alguien</h2>
      <a class="boton whatsapp" data-testid="whatsapp" href={linkWhatsApp(resultado, filtros, urlActual())} target="_blank" rel="noopener noreferrer">
        WhatsApp
      </a>
      <button type="button" class="secundario" data-testid="instagram" onClick={instagram}>Historia de Instagram</button>
      {puedeCompartir && (
        <button type="button" class="secundario" data-testid="compartir-nativo" onClick={compartir}>Más opciones…</button>
      )}
      {aviso && <p class="aviso-descarga" role="status">{aviso}</p>}
    </section>
  );
}
