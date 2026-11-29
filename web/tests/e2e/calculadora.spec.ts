/** E2E de la calculadora (#3). Cada test declara su tarjeta: protects / fails_when / no_claim. */
import { expect, test } from '@playwright/test';

test('carga con valores por defecto, muestra número, IC y etiqueta; cambiar la edad cambia el número y la URL', async ({ page }) => {
  // protects=criterios 5 y 7 de #3 y DoD 1: con los defaults se ven número, %, IC 90%, "Estimación poco precisa" si cv > 0,333,
  // y un cambio de filtro recalcula y actualiza la URL con replaceState;
  // fails_when=el resultado no se renderiza, no se recalcula o la URL no refleja el filtro;
  // no_claim=no mide el presupuesto de 150 ms ni valida los números contra un cálculo externo.
  await page.goto('./');
  const numero = page.getByTestId('numero');
  await expect(numero).toHaveText(/^\d[\d.]*$|^menos de/);
  await expect(page.getByTestId('ic90')).toContainText('Intervalo del 90%');
  await expect(page.getByTestId('pct')).toContainText('%');
  await expect(page.getByTestId('casos')).toContainText('casos de la encuesta');
  await expect(page.getByText('personas en el departamento Rosario')).toBeVisible();
  // con los datos reales de 2024-T3..2026-T2 el default tiene ~10 casos y cv ≈ 0,46
  await expect(page.getByTestId('poco-preciso')).toHaveText('Estimación poco precisa');
  expect(page.url()).toContain('edad=30-45');

  const antes = await numero.textContent();
  await page.locator('input[name="ingreso"]').fill('0');
  await page.locator('input[name="ingreso"]').press('Tab');
  await page.locator('input[name="edadMin"]').fill('25');
  await page.locator('input[name="edadMin"]').press('Tab');
  await expect(numero).not.toHaveText(antes ?? '');
  expect(page.url()).toContain('edad=25-45');
  expect(page.url()).toContain('ingreso=0');
});

test('un link con filtros abre con esos filtros cargados; con moneda=usd el ingreso se muestra en USD y sigue en ARS en la URL', async ({ page }) => {
  // protects=criterios 7 y 9 de #3: ?sexo=m&ori=hom&edad=25-35&altura=0 precarga los filtros; moneda=usd muestra ARS/ars_por_usd;
  // fails_when=algún filtro de la URL se ignora o el ingreso en la URL pasa a USD;
  // no_claim=no prueba que el tipo de cambio sea el vigente.
  await page.goto('./?sexo=m&ori=hom&edad=25-35&altura=0');
  await expect(page.getByTestId('numero')).toBeVisible();
  await expect(page.locator('input[name="sexo"][value="m"]')).toBeChecked();
  await expect(page.locator('input[name="ori"][value="hom"]')).toBeChecked();
  await expect(page.locator('input[name="ori"][value="het"]')).not.toBeChecked();
  await expect(page.locator('input[name="edadMin"]')).toHaveValue('25');
  await expect(page.locator('input[name="edadMax"]')).toHaveValue('35');
  await expect(page.locator('input[name="sinAltura"]')).toBeChecked();
  await expect(page.getByTestId('resultado')).toContainText('mujeres de 25 a 35 años');

  const data = await (await page.request.get('data/data.json')).json();
  await page.goto('./?moneda=usd&ingreso=3200000');
  await expect(page.locator('input[name="ingreso"]')).toHaveValue(String(Math.round(3_200_000 / data.usd.ars_por_usd)));
  expect(page.url()).toContain('ingreso=3200000');
  expect(page.url()).toContain('moneda=usd');
});

test('si falla la carga de data.json se ve el error y "Reintentar" recupera', async ({ page }) => {
  // protects=mensaje "No pudimos cargar los datos" y reintento funcional;
  // fails_when=la página queda en blanco, el error no aparece o el botón no vuelve a pedir los datos;
  // no_claim=no prueba fallos parciales (JSON truncado) ni el skeleton (dura milisegundos en local).
  let primera = true;
  await page.route('**/data/data.json', async (route) => {
    if (primera) {
      primera = false;
      await route.abort('failed');
    } else {
      await route.continue();
    }
  });
  await page.goto('./');
  await expect(page.getByTestId('error')).toContainText('No pudimos cargar los datos');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByTestId('numero')).toBeVisible();
});
