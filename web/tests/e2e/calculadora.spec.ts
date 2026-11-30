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
  // el rango (IC 90%) es el titular: "entre A y B"
  await expect(page.getByTestId('ic90')).toHaveText(/^entre \d[\d.]* y \d[\d.]*$/);
  await expect(page.getByText('¿Por qué un rango?')).toBeVisible();
  await expect(page.getByTestId('pct')).toContainText('%');
  await expect(page.getByTestId('casos')).toHaveText(/^Departamento Rosario, población 2022$/);
  await expect(page.getByTestId('resultado')).not.toContainText('personas encuestadas');
  await expect(page.getByTestId('autoria')).toHaveText('Hecho por Agustín Wagner');
  // con los datos reales de 2024-T3..2026-T2 el default tiene ~10 casos y cv ≈ 0,46
  await expect(page.getByTestId('poco-preciso')).toContainText('Número muy aproximado');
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

test('en celular los filtros van primero; la barrita fija muestra el titular desde el inicio, se actualiza, y al tocarla lleva al resultado', async ({ page }) => {
  // protects=en pantallas chicas se configuran los filtros arriba y se ve el resultado en la barrita mientras se cambian;
  // tocar la barrita lleva al resultado completo y ahí la barrita desaparece;
  // fails_when=el resultado aparece antes que los filtros, la barrita no está al entrar, muestra otro texto que el titular,
  // no se actualiza al cambiar un filtro, o no lleva al resultado;
  // no_claim=no prueba que se oculte en escritorio (lo resuelve CSS con media query) ni la animación del scroll.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const filtros = page.getByRole('form', { name: 'Filtros' });
  const titular = page.getByTestId('ic90');
  await expect(filtros).toBeInViewport();
  await expect(titular).not.toBeInViewport();
  const filtrosY = (await filtros.boundingBox())!.y;
  const resultadoY = (await page.getByTestId('resultado').boundingBox())!.y;
  expect(filtrosY).toBeLessThan(resultadoY);

  const mini = page.getByTestId('mini');
  await expect(mini).toBeVisible();
  await expect(mini).toContainText((await titular.textContent())!);
  // un filtro de arriba (sexo), para que el resultado siga fuera de pantalla y la barrita visible
  await page.getByText('una mujer', { exact: true }).click();
  await expect(mini).toContainText('mujeres así');
  await expect(mini).toContainText((await titular.textContent())!);

  await mini.click();
  await expect(titular).toBeInViewport();
  await expect(mini).toHaveCount(0);
});

test('la aclaración de competencia se ve siempre; con los defaults es "muy alta" y baja al quitar filtros "buenos"', async ({ page }) => {
  // protects=el aviso de competencia está siempre en pantalla y su nivel baja cuando se sacan requisitos;
  // fails_when=no se renderiza con algún filtro, o no cambia de nivel al quitar altura e ingreso;
  // no_claim=no prueba todos los límites de nivel (los cubre textos.test.ts).
  await page.goto("./");
  const aviso = page.getByTestId("competencia");
  await expect(aviso).toContainText("Competencia: muy alta");
  await expect(aviso).toContainText("vas a competir con muchas otras mujeres");
  // el recuadro de competencia va arriba de "¿Por qué un rango?"
  const yComp = (await aviso.boundingBox())!.y;
  const yPorQue = (await page.getByText("¿Por qué un rango?").boundingBox())!.y;
  expect(yComp).toBeLessThan(yPorQue);
  await page.locator('input[name="sinAltura"]').check();
  await expect(aviso).toContainText("Competencia: alta");
  await page.locator('input[name="ingreso"]').fill("0");
  await page.locator('input[name="ingreso"]').press("Tab");
  await expect(aviso).toContainText("Competencia: media");
});

test('vehículo: se elige el año de modelo y queda en la URL; la nota de hijos explica que pueden vivir en otro hogar', async ({ page }) => {
  // protects=el filtro de vehículo ofrece años (desde 2021 restringe más que desde 2016) y se guarda en la URL;
  // la aclaración de hijos está visible junto al filtro;
  // fails_when=no se puede elegir el año, el año no cambia el resultado ni la URL, o falta la nota de hijos;
  // no_claim=no valida los porcentajes del parque (los cubren los tests de pipeline y de estimate).
  await page.goto('./?ingreso=0&altura=0&vivienda=0&hijos=any');
  const numero = page.getByTestId('numero');
  await expect(numero).toBeVisible();
  const n2016 = Number((await numero.textContent())!.replace(/\./g, ''));
  await page.getByText('desde 2021', { exact: true }).click();
  await expect.poll(() => page.url()).toContain('auto=2021');
  await expect.poll(async () => Number((await numero.textContent())!.replace(/\./g, ''))).toBeLessThan(n2016);
  await expect(page.getByTestId('nota-hijos')).toContainText('Puede no tener hijos, o tenerlos pero que no vivan con él');
});

test('"¿Y ahora qué?" aparece con competencia alta o muy alta, se despliega, y desaparece con competencia media', async ({ page }) => {
  // protects=la sección de señales se ofrece solo cuando la competencia es alta/muy alta, cerrada por defecto,
  // ubicada entre el resultado y "Mandáselo a alguien";
  // fails_when=no aparece con los defaults (muy alta), aparece abierta, no se puede abrir, queda en otro lugar,
  // o sigue visible con competencia media;
  // no_claim=no prueba el texto completo ni la concordancia para mujeres.
  await page.goto('./');
  const seccion = page.getByTestId('y-ahora');
  await expect(seccion).toBeVisible();
  await expect(seccion).not.toHaveAttribute('open', '');
  await expect(seccion.getByText('Lo que marca la diferencia es la constancia.')).toBeHidden();
  const yRes = (await page.getByTestId('resultado').boundingBox())!.y;
  const ySec = (await seccion.boundingBox())!.y;
  const yComp = (await page.getByRole('region', { name: 'Compartir' }).boundingBox())!.y;
  expect(yRes).toBeLessThan(ySec);
  expect(ySec).toBeLessThan(yComp);

  await seccion.getByText('¿Y ahora qué?').click();
  await expect(seccion.getByText('Lo que marca la diferencia es la constancia.')).toBeVisible();
  await expect(seccion).toContainText('Ghosting');

  // sin altura ni ingreso: competencia media → la sección no se muestra
  await page.goto('./?altura=0&ingreso=0');
  await expect(page.getByTestId('competencia')).toContainText('Competencia: media');
  await expect(page.getByTestId('y-ahora')).toHaveCount(0);
});
