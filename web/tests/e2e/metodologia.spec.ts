/** E2E de la página de metodología (#4). Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { expect, test } from '@playwright/test';

test('se ven todas las fuentes de data.json', async ({ page }) => {
  // protects=criterio 1 de #4: altura.fuente, orientacion.fuente, vehiculo.fuentes, censo.geografia, eph.trimestres,
  // ipc.ultimo_mes y usd.fecha aparecen en la página (leídos en tiempo de ejecución);
  // fails_when=alguno falta o está escrito a mano y no coincide con data.json; no_claim=no revisa que las URL respondan.
  const data = await (await page.request.get('data/data.json')).json();
  await page.goto('./metodologia.html');
  await expect(page.getByTestId('altura-fuente')).toHaveText(data.altura.fuente);
  await expect(page.getByTestId('orientacion-fuente')).toHaveText(data.orientacion.fuente);
  for (const f of data.vehiculo.fuentes) await expect(page.getByTestId('vehiculo-fuentes')).toContainText(f);
  await expect(page.getByTestId('censo-geografia')).toHaveText(data.censo.geografia);
  await expect(page.getByTestId('eph-trimestres')).toHaveText(data.eph.trimestres.join(', '));
  await expect(page.getByTestId('usd-fecha')).toHaveText(data.usd.fecha);
  await expect(page.getByTestId('ipc-mes')).not.toBeEmpty();
  for (const id of ['geografia', 'poblacion', 'ingreso', 'hijos', 'vivienda', 'altura', 'vehiculo', 'orientacion', 'independencia']) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
});

test('cada ícono "supuesto" de la calculadora enlaza a su limitación con ancla', async ({ page }) => {
  // protects=criterio 2 de #4: los íconos de altura, auto y orientación llevan a #altura, #vehiculo y #orientacion;
  // fails_when=un enlace apunta a otra ancla o el ancla no existe en la metodología; no_claim=no prueba el tooltip en táctil.
  await page.goto('./');
  for (const ancla of ['altura', 'vehiculo', 'orientacion']) {
    await expect(page.getByTestId(`supuesto-${ancla}`)).toHaveAttribute('href', `/solteros-rosario/metodologia.html#${ancla}`);
  }
  await page.getByTestId('supuesto-vehiculo').click();
  await expect(page).toHaveURL(/metodologia\.html#vehiculo$/);
  await expect(page.locator('#vehiculo')).toBeVisible();
  await expect(page.locator('#vehiculo')).toContainText('ENGHo');
});

test('la fecha del IPC es dinámica: ultimo_mes "2027-01" se muestra como "enero 2027"', async ({ page }) => {
  // protects=criterio 3 de #4: la fecha sale de data.json en tiempo de ejecución; fails_when=está escrita en el HTML o mal formateada;
  // no_claim=no prueba el resto de los meses (cubierto por el test unitario de formatMes).
  await page.route('**/data/data.json', async (route) => {
    const resp = await route.fetch();
    const json = await resp.json();
    json.ipc.ultimo_mes = '2027-01';
    await route.fulfill({ response: resp, json });
  });
  await page.goto('./metodologia.html');
  await expect(page.getByTestId('ipc-mes')).toHaveText('enero 2027');
});
