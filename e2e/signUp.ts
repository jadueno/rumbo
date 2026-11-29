import { expect, type Page } from "@playwright/test";

let count = 0;

/**
 * Crea una cuenta nueva (cada test la suya, con su bóveda vacía), guarda el código de recuperación, rellena la puesta
 * en marcha y deja la app abierta en «Resumen».
 */
export async function signUp(page: Page): Promise<void> {
  const email = `e2e-${Date.now()}-${count++}@rumbo.test`;
  await page.goto("/crear-cuenta");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/^Contraseña \(mínimo/).fill("contraseña-de-prueba");
  await page.getByLabel("Repite la contraseña").fill("contraseña-de-prueba");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Guarda tu código de recuperación" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Empezar" }).click();
  await page.getByLabel("Nombre").fill("Prueba");
  await page.getByLabel("Fecha de nacimiento").fill("1990-01-01");
  await page.getByRole("button", { name: "Guardar perfil" }).click();
  await expect(page.getByRole("button", { name: "Resumen" }).first()).toBeVisible();
}
