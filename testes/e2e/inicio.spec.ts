import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  CatalogoSimulado,
  entrar,
  semRolagemHorizontal,
  simularSupabase,
} from "./simulador";

test.describe("início", () => {
  test("base vazia mostra Vamos começar", async ({ page }) => {
    await simularSupabase(page, { catalogo: new CatalogoSimulado() });
    await entrar(page);
    await expect(
      page.getByRole("heading", { name: "Vamos começar" }),
    ).toBeVisible();
    await semRolagemHorizontal(page);
  });

  test("mostra o que receber agora, esconde valores e lembra", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const ana = c.cliente("Ana Maria Souza");
    c.divida(ana, [{ vencimento: "2026-01-10", valor: 5000 }]);
    c.produto("Anel Solitário", { quantidade: 0 });
    await simularSupabase(page, { catalogo: c });
    await entrar(page);
    await expect(
      page.getByRole("heading", { name: "Para receber agora" }),
    ).toBeVisible();
    await expect(page.getByText("Ana Maria Souza").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Avisos" })).toBeVisible();
    await page.waitForTimeout(160); // deixa a tela terminar de aparecer (150 ms) antes de medir o contraste
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".tela-entrando")].every(
        (e) => getComputedStyle(e).opacity === "1",
      ),
    );
    const r = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
    await page.getByRole("button", { name: /Esconder valores/ }).click();
    await expect(page.getByText("•••").first()).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("button", { name: /Mostrar valores/ }),
    ).toBeVisible();
  });
});
