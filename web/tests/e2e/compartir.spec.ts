/** E2E de compartir (#5). Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('Instagram descarga un PNG de 1080×1920 y avisa; el link de WhatsApp reproduce los filtros', async ({ page }) => {
  // protects=criterios 1 y 2 de #5: la descarga se llama solteros-rosario.png, mide 1080×1920, aparece el aviso,
  // y el link de WhatsApp lleva la URL actual con todos los filtros que, al abrirla, da el mismo número;
  // fails_when=el canvas tiene otro tamaño, no se descarga, o la URL compartida pierde filtros;
  // no_claim=no prueba la publicación real en Instagram ni en WhatsApp ni lee el texto dibujado (cubierto por el unit test).
  await page.goto('./?sexo=v&edad=25-40&ingreso=0&altura=175');
  const numero = await page.getByTestId('numero').textContent();

  const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByTestId('instagram').click()]);
  expect(descarga.suggestedFilename()).toBe('solteros-rosario.png');
  const png = readFileSync((await descarga.path())!);
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(1080);
  expect(png.readUInt32BE(20)).toBe(1920);
  await expect(page.getByRole('status')).toHaveText('Imagen descargada: subila a tu historia de Instagram');

  const href = (await page.getByTestId('whatsapp').getAttribute('href'))!;
  expect(href.startsWith('https://wa.me/?text=')).toBe(true);
  const texto = decodeURIComponent(href.slice('https://wa.me/?text='.length));
  const url = texto.slice(texto.indexOf('http'));
  expect(url).toContain('edad=25-40');
  expect(url).toContain('altura=175');
  const pagina2 = await page.context().newPage();
  await pagina2.goto(url);
  await expect(pagina2.getByTestId('numero')).toHaveText(numero!);
});

test('sin navigator.share el botón Compartir no se renderiza; con navigator.share sí', async ({ browser }) => {
  // protects=criterio 3 de #5: el botón nativo aparece solo si existe navigator.share;
  // fails_when=se muestra un botón que no funciona o se oculta donde sí hay share;
  // no_claim=no prueba la hoja de compartir del sistema operativo.
  const sin = await browser.newContext();
  await sin.addInitScript(() => {
    // @ts-expect-error se borra a propósito para simular un navegador sin Web Share API
    delete Navigator.prototype.share;
  });
  const p1 = await sin.newPage();
  await p1.goto('./');
  await expect(p1.getByTestId('instagram')).toBeVisible();
  await expect(p1.getByTestId('compartir-nativo')).toHaveCount(0);
  await sin.close();

  const con = await browser.newContext();
  await con.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'share', { value: async () => undefined, configurable: true });
  });
  const p2 = await con.newPage();
  await p2.goto('./');
  await expect(p2.getByTestId('compartir-nativo')).toBeVisible();
  await con.close();
});
