import { expect, test, type Page } from "@playwright/test";

const password = "contraseña-de-prueba";

async function closeSession(page: Page) {
  await page.getByRole("button", { name: "Tu cuenta" }).first().click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Tus finanzas claras/ })).toBeVisible();
}

test("los datos sobreviven a cerrar sesión, volver a entrar y recuperar la cuenta con el código", async ({ page }) => {
  const email = `e2e-cuenta-${Date.now()}@rumbo.test`;
  await page.goto("/crear-cuenta");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/^Contraseña \(mínimo/).fill(password);
  await page.getByLabel("Repite la contraseña").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Guarda tu código de recuperación" })).toBeVisible({ timeout: 20_000 });
  const code = (await page.locator("p.font-mono").innerText()).replace(/\s/g, "");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Empezar" }).click();
  await page.getByLabel("Nombre").fill("Marta");
  await page.getByLabel("Fecha de nacimiento").fill("1988-02-03");
  await page.getByRole("button", { name: "Guardar perfil" }).click();
  await expect(page.getByText("Hola Marta")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Hola Marta")).toBeVisible();

  await closeSession(page);
  await page.goto("/entrar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Hola Marta")).toBeVisible({ timeout: 20_000 });

  await closeSession(page);
  await page.goto("/recuperar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Código de recuperación").fill(code);
  await page.getByLabel(/Contraseña nueva/).fill("otra-contraseña-nueva");
  await page.getByRole("button", { name: "Poner contraseña nueva" }).click();
  await expect(page.getByText("Hola Marta")).toBeVisible({ timeout: 20_000 });

  await closeSession(page);
  await page.goto("/entrar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Email o contraseña incorrectos")).toBeVisible({ timeout: 20_000 });
});
