import { expect, test, type Locator, type Page } from "@playwright/test";

const AHORA = new Date("2026-11-04T12:00:00-03:00"); // miércoles

const enlace = (page: Page, nombre: string) => page.getByRole("navigation").getByRole("link", { name: new RegExp(`^${nombre}`) });
const entrada = (page: Page) => page.getByRole("textbox", { name: "Añadir tarea" });

async function agregar(page: Page, texto: string) {
  await entrada(page).fill(texto);
  await entrada(page).press("Enter");
  await expect(entrada(page)).toHaveValue("");
}

async function arrastrar(page: Page, origen: Locator, destino: Locator) {
  const a = await origen.boundingBox();
  await destino.scrollIntoViewIfNeeded();
  const b = await destino.boundingBox();
  if (!a || !b) throw new Error("No se encontró dónde arrastrar");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(120);
}

test.describe("matriz", () => {
  test("arrastrar entre cuadrantes cambia la prioridad", async ({ page }) => {
    await page.clock.setFixedTime(AHORA);
    await page.goto("/#/tareas/bandeja");
    await agregar(page, "Entregar informe !alta");
    await agregar(page, "Ordenar correo");
    await agregar(page, "Hecha ya !alta");
    await page.getByTestId("fila-tarea").filter({ hasText: "Hecha ya" }).getByRole("checkbox").click();

    await enlace(page, "Matriz").click();
    const cuadrante = (n: string) => page.getByRole("region", { name: n, exact: true });
    await expect(cuadrante("Urgencia alta + Importancia alta")).toContainText("Entregar informe");
    await expect(cuadrante("Urgencia mínima + Importancia mínima")).toContainText("Ordenar correo");
    // Solo pendientes.
    await expect(page.getByTestId("cuadrante").filter({ hasText: "Hecha ya" })).toHaveCount(0);

    const fila = cuadrante("Urgencia mínima + Importancia mínima").getByTestId("fila-tarea").filter({ hasText: "Ordenar correo" });
    await fila.hover();
    await arrastrar(page, fila.getByRole("button", { name: "Mover Ordenar correo" }), cuadrante("Urgencia baja + Importancia baja"));
    await expect(cuadrante("Urgencia baja + Importancia baja")).toContainText("Ordenar correo");
    await expect(cuadrante("Urgencia mínima + Importancia mínima")).not.toContainText("Ordenar correo");

    // La prioridad cambió de verdad y persiste.
    await page.reload();
    await page.getByRole("button", { name: /^Ordenar correo/ }).click();
    await expect(page.getByRole("complementary", { name: "Detalle de la tarea" }).getByRole("group", { name: "Prioridad" }).getByRole("button", { name: "Baja" })).toHaveAttribute("aria-pressed", "true");
  });

  test("añadir en un cuadrante y filtrar", async ({ page }) => {
    await page.clock.setFixedTime(AHORA);
    await page.goto("/#/tareas/bandeja");
    await agregar(page, "Con etiqueta #casa");
    await page.goto("/#/matriz");
    const cuadrante = (n: string) => page.getByRole("region", { name: n, exact: true });

    await page.getByRole("button", { name: "Añadir tarea en Urgencia media + Importancia media" }).click();
    const nueva = page.getByRole("dialog", { name: "Nueva tarea" });
    await nueva.getByRole("textbox", { name: "Añadir tarea" }).fill("Llamar al gas");
    await nueva.getByRole("button", { name: "Crear tarea" }).click();
    await expect(cuadrante("Urgencia media + Importancia media")).toContainText("Llamar al gas");
    const fila = cuadrante("Urgencia media + Importancia media").getByTestId("fila-tarea");
    await expect(fila.locator("time")).toHaveCount(1);
    await expect(fila).not.toContainText("Bandeja");

    await page.getByLabel("Filtrar por etiqueta").click();
    await page.getByRole("option", { name: /casa/i }).click();
    await expect(page.getByTestId("fila-tarea")).toHaveCount(1);
    await expect(page.getByTestId("fila-tarea")).toContainText("Con etiqueta");
    await page.getByLabel("Filtrar por etiqueta").click();
    await page.getByRole("option", { name: "Todas las etiquetas" }).click();
    await expect(page.getByLabel("Filtrar por lista")).toHaveCount(0);
    await expect(page.getByTestId("fila-tarea")).toHaveCount(2);
  });
});

test.describe("hábitos", () => {
  async function crear(page: Page, nombre: string, ajustes?: () => Promise<void>) {
    await page.getByRole("button", { name: "Nuevo hábito" }).click();
    await page.getByLabel("Nombre del hábito").fill(nombre);
    if (ajustes) await ajustes();
    await page.getByRole("button", { name: "Crear hábito" }).click();
    await expect(page.getByTestId("habito").filter({ hasText: nombre })).toBeVisible();
  }

  test("marcar días, consultar el historial y archivar", async ({ page }) => {
    await page.clock.setFixedTime(AHORA);
    await page.goto("/#/habitos");
    await crear(page, "Leer", async () => {
      await page.getByRole("dialog").getByLabel("Fecha de inicio").fill("2026-11-01");
      await page.getByRole("button", { name: "Icono libro" }).click();
    });

    const fila = page.getByTestId("habito").filter({ hasText: "Leer" });
    await expect(fila.getByTestId("racha-fila")).toHaveCount(0);
    // Los días se marcan al desplegar la tarjeta.
    await fila.getByRole("button", { name: "Desplegar Leer" }).click();

    // Los días anteriores al inicio no se pueden marcar.
    await expect(fila.getByRole("button", { name: /^Leer, viernes 30 de octubre/ })).toBeDisabled();

    await fila.getByRole("button", { name: /^Leer, lunes 2 de noviembre/ }).click();
    await fila.getByRole("button", { name: /^Leer, martes 3 de noviembre/ }).click();
    await fila.getByRole("button", { name: /^Leer, miércoles 4 de noviembre/ }).click();

    // El segundo toque lo desmarca y el tercero lo vuelve a marcar.
    const hoy = fila.getByRole("button", { name: /^Leer, miércoles 4 de noviembre/ });
    await hoy.click();
    await expect(hoy).toHaveAttribute("data-estado", "vacio");
    await hoy.click();
    await expect(hoy).toHaveAttribute("data-estado", "hecho");

    // Historial con cumplimiento y calendario.
    const historial = fila.getByRole("region", { name: "Historial de Leer" });
    await expect(historial).toBeVisible();
    await expect(historial.getByTestId("veces")).toHaveText("3");
    await expect(historial.getByTestId("cumplimiento")).toHaveText("75 %");
    await expect(historial.getByTestId("mes-habito")).toHaveText(/noviembre 2026/i);
    await historial.getByRole("button", { name: /^1 de noviembre/ }).click();
    await expect(historial.getByTestId("veces")).toHaveText("4");
    await expect(historial.getByTestId("cumplimiento")).toHaveText("100 %");

    // El historial se cierra y se abre junto con la tarjeta.
    await fila.getByRole("button", { name: "Cerrar Leer" }).click();
    await expect(historial).toHaveCount(0);
    await fila.getByRole("button", { name: "Desplegar Leer" }).click();
    await expect(historial).toBeVisible();

    // Persiste.
    await page.reload();

    // Apagar "Activo" lo deja en la lista, sin poder marcarlo, y conserva su historial.
    const leer = page.getByTestId("habito").filter({ hasText: "Leer" });
    await leer.getByRole("switch", { name: "Activo: Leer" }).click();
    await expect(leer.getByRole("switch", { name: "Activo: Leer" })).toHaveAttribute("aria-checked", "false");
    await leer.getByRole("button", { name: "Desplegar Leer" }).click();
    await expect(historial.getByTestId("veces")).toHaveText("4");
    await expect(leer.getByRole("button", { name: /^Leer, miércoles 4 de noviembre/ })).toBeDisabled();

    // Desplegado se cambian el color (también uno a elección) y la frecuencia, y queda guardado.
    await leer.getByRole("button", { name: "Otro color" }).click();
    // El cuadro del selector: arrastrar el círculo hasta la esquina derecha de arriba da blanco, a la izquierda el tono puro.
    const cuadro = leer.getByRole("slider", { name: "Intensidad y brillo" });
    const caja = (await cuadro.boundingBox())!;
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await page.mouse.down();
    await page.mouse.move(caja.x + 2, caja.y + 2, { steps: 5 });
    await page.mouse.up();
    const rojoOtro = await cuadro.getAttribute("aria-valuetext");
    expect(rojoOtro).toMatch(/^#[0-9a-f]{6}$/);
    await leer.getByRole("slider", { name: "Tono" }).press("ArrowDown");
    await expect(cuadro).not.toHaveAttribute("aria-valuetext", rojoOtro!);
    const elegido = (await cuadro.getAttribute("aria-valuetext"))!;
    await leer.getByRole("button", { name: "Veces por semana" }).click();
    await leer.getByRole("button", { name: "Guardar" }).click();
    await expect(leer).toContainText("3 veces por semana");
    await page.reload();
    await expect(page.getByTestId("habito").filter({ hasText: "Leer" })).toContainText("3 veces por semana");
    await page.getByTestId("habito").filter({ hasText: "Leer" }).getByRole("button", { name: "Desplegar Leer" }).click();
    await page.getByRole("button", { name: "Otro color" }).click();
    await expect(page.getByRole("slider", { name: "Intensidad y brillo" })).toHaveAttribute("aria-valuetext", elegido);

    // Eliminar (dentro de la tarjeta abierta) lo borra, con confirmación.
    await page.getByTestId("habito").filter({ hasText: "Leer" }).getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("button", { name: "Borrar para siempre" }).click();
    await expect(page.getByTestId("habito")).toHaveCount(0);
  });

  test("objetivo por día con cantidad y varias veces por semana", async ({ page }) => {
    await page.clock.setFixedTime(AHORA);
    await page.goto("/#/habitos");
    await crear(page, "Agua", async () => {
      await page.getByRole("dialog").getByLabel("Objetivo por día").fill("8");
      // Ya no se pide unidad; bajo el nombre van la fecha de inicio y la de fin.
      await expect(page.getByRole("dialog").getByLabel("Unidad")).toHaveCount(0);
      await expect(page.getByRole("dialog").getByLabel("Fecha de inicio")).toBeVisible();
      await expect(page.getByRole("dialog").getByLabel("Fecha de fin")).toBeVisible();
    });
    const agua = page.getByTestId("habito").filter({ hasText: "Agua" });
    await expect(agua).toContainText("· 8");
    await agua.getByRole("button", { name: "Desplegar Agua" }).click();
    const hoy = agua.getByRole("button", { name: /^Agua, miércoles 4 de noviembre/ });

    await hoy.click();
    await page.getByRole("dialog").getByLabel("Cantidad").fill("3");
    await page.getByRole("dialog").getByRole("button", { name: "Guardar" }).click();
    await expect(hoy).toHaveAttribute("data-estado", "parcial");
    await expect(hoy).toHaveText("3");

    await hoy.click();
    await page.getByRole("dialog").getByLabel("Cantidad").fill("8");
    await page.getByRole("dialog").getByRole("button", { name: "Guardar" }).click();
    await expect(hoy).toHaveAttribute("data-estado", "hecho");
    await expect(agua.getByTestId("veces")).toHaveText("1");

    await crear(page, "Correr", async () => {
      await page.getByRole("dialog").getByRole("group", { name: "Frecuencia", exact: true }).getByRole("button", { name: "Veces por semana" }).click();
      await page.getByRole("dialog").getByLabel("Veces por semana").fill("1");
    });
    const correr = page.getByTestId("habito").filter({ hasText: "Correr" });
    await expect(correr).toContainText("1 vez por semana");
    await correr.getByRole("button", { name: "Desplegar Correr" }).click();
    await correr.getByRole("button", { name: /^Correr, miércoles 4 de noviembre/ }).click();
    await expect(correr.getByTestId("veces")).toHaveText("1");
  });

  test("días de la semana y recordatorio", async ({ page }) => {
    await page.clock.setFixedTime(AHORA);
    await page.goto("/#/habitos");
    await crear(page, "Clase", async () => {
      await page.getByRole("dialog").getByRole("group", { name: "Frecuencia", exact: true }).getByRole("button", { name: "Algunos días" }).click();
      for (const d of ["martes", "miércoles", "jueves"]) await page.getByRole("dialog").getByRole("button", { name: d, exact: true }).click();
      await page.getByRole("dialog").getByLabel("Hora del recordatorio").fill("09:00");
    });
    const fila = page.getByTestId("habito").filter({ hasText: "Clase" });
    await expect(fila).toContainText("lun, vie");
    await fila.getByRole("button", { name: "Desplegar Clase" }).click();
    await expect(fila.getByRole("button", { name: /^Clase, miércoles 4 de noviembre/ })).toBeDisabled();
    // Hoy no está programado: no avisa.
    await expect(page.getByTestId("aviso")).toHaveCount(0);

    await crear(page, "Estirar", async () => {
      await page.getByRole("dialog").getByLabel("Hora del recordatorio").fill("09:00");
    });
    await expect(page.getByTestId("aviso")).toContainText("Estirar");
    await page.reload();
    await expect(page.getByTestId("habito").filter({ hasText: "Estirar" })).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByTestId("aviso")).toHaveCount(0);
  });
});

test.describe("móvil", () => {
  test.use({ viewport: { width: 390, height: 780 } });

  test("las pantallas nuevas caben y funcionan", async ({ page }) => {
    await page.clock.setFixedTime(AHORA);
    await page.goto("/#/habitos");
    await page.getByRole("button", { name: "Nuevo hábito" }).click();
    await page.getByLabel("Nombre del hábito").fill("Leer");
    await page.getByRole("button", { name: "Crear hábito" }).click();
    await page.getByRole("button", { name: "Desplegar Leer" }).click();
    await page.getByTestId("habito").getByRole("button", { name: /^Leer, miércoles/ }).click();
    await expect(page.getByTestId("habito").getByTestId("veces")).toHaveText("1");

    for (const ruta of ["/#/habitos", "/#/matriz"]) {
      await page.goto(ruta);
      await page.waitForTimeout(100);
      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(desborde, `desborde horizontal en ${ruta}`).toBeLessThanOrEqual(0);
    }
    await page.goto("/#/matriz");
    await page.getByRole("button", { name: "Añadir tarea en Urgencia alta + Importancia alta" }).click();
    const nueva = page.getByRole("dialog", { name: "Nueva tarea" });
    await nueva.getByRole("textbox", { name: "Añadir tarea" }).fill("Desde el móvil");
    await nueva.getByRole("button", { name: "Crear tarea" }).click();
    await expect(page.getByRole("region", { name: "Urgencia alta + Importancia alta", exact: true })).toContainText("Desde el móvil");

    // En el celular el menú va abajo, con iconos.
    await page.getByTestId("menu-abajo").getByRole("link", { name: "Hábitos", exact: true }).click();
    await expect(page).toHaveURL(/#\/habitos$/);
  });
});

test("mover la ficha del 2 al 1 y guardar subtareas", async ({ page }) => {
  await page.goto("/#/matriz");
  const zonas = page.getByTestId("cuadrante");
  await zonas.nth(1).getByRole("button", { name: /Añadir tarea/ }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByRole("textbox", { name: "Añadir tarea" }).fill("Organizar visita");
  await dialogo.getByLabel("Nueva subtarea").fill("Confirmar");
  await dialogo.getByRole("button", { name: "Añadir subtarea" }).click();
  await dialogo.getByLabel("Nueva subtarea").fill("Reservar");
  await dialogo.getByRole("button", { name: "Crear tarea" }).click();
  const ficha = zonas.nth(1).locator(".matriz-ficha-meta");
  await expect(ficha.getByLabel("Fecha flexible")).toBeVisible();
  await arrastrar(page, ficha, zonas.first());
  await expect(zonas.first()).toContainText("Organizar visita");
  await page.reload();
  await zonas.first().getByText("Organizar visita").click();
  await expect(page.getByLabel("Título de la subtarea")).toHaveCount(2);
  await page.getByLabel("Completar subtarea: Confirmar").click();
  await page.getByLabel("Nueva subtarea").fill("Viajar");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.reload();
  await zonas.first().getByText("Organizar visita").click();
  await expect(page.getByLabel("Título de la subtarea")).toHaveCount(3);
  await expect(page.getByLabel("Completar subtarea: Confirmar")).toBeChecked();
});
