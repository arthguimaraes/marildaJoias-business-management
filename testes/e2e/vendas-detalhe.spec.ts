import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  CatalogoSimulado,
  entrar,
  semRolagemHorizontal,
  simularSupabase,
} from "./simulador";

async function semFalhasAxe(pagina: Page) {
  await pagina.waitForTimeout(160); // deixa a tela terminar de aparecer (150 ms) antes de medir o contraste
  await pagina.waitForFunction(() =>
    [...document.querySelectorAll(".tela-entrando")].every(
      (e) => getComputedStyle(e).opacity === "1",
    ),
  );
  const r = await new AxeBuilder({ page: pagina })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    r.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    ),
  ).toEqual([]);
}

async function vendaFeita(pagina: Page) {
  const c = new CatalogoSimulado();
  c.produto("Anel solitário prata", { quantidade: 3, preco_venda: 10000 });
  await simularSupabase(pagina, { catalogo: c });
  await entrar(pagina);
  await expect(pagina.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  await pagina.goto("/vendas/nova");
  await pagina.getByLabel("Buscar peça").fill("Anel");
  await pagina.getByRole("button", { name: /Anel/ }).first().click();
  await pagina.getByRole("radio", { name: "Pagou tudo agora" }).check();
  await pagina.getByRole("radio", { name: "Dinheiro" }).check();
  await pagina.getByRole("button", { name: "Confirmar venda" }).click();
  await pagina
    .getByRole("dialog", { name: "Confirmar venda" })
    .getByRole("button", { name: "Confirmar" })
    .click();
  await expect(pagina).toHaveURL(/\/vendas\/v1\/salva$/);
  return c;
}

test.describe("lista e detalhe de vendas", () => {
  test("menu leva à lista, que abre o detalhe", async ({ page }) => {
    await vendaFeita(page);
    await page.goto("/");
    await page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Vendas" })
      .click();
    await expect(page).toHaveURL(/\/vendas$/);
    await expect(page.getByText("Anel solitário prata")).toBeVisible();
    await semFalhasAxe(page);
    await semRolagemHorizontal(page);
    await page.getByText("Anel solitário prata").first().click();
    await expect(page).toHaveURL(/\/vendas\/v1$/);
    await semFalhasAxe(page);
  });

  test("cancelar pede motivo e destino, depois devolve a peça ao estoque", async ({
    page,
  }) => {
    const c = await vendaFeita(page);
    await page.goto("/vendas/v1");
    await page.getByRole("button", { name: "Cancelar venda" }).click();
    const d = page.getByRole("dialog");
    await semFalhasAxe(page);
    await d.getByRole("button", { name: "Cancelar esta venda" }).click();
    await expect(d).toBeVisible();
    await d.getByRole("textbox").last().fill("Cliente desistiu");
    const devolver = d.getByRole("radio").first();
    await devolver.check();
    await d.getByRole("button", { name: "Cancelar esta venda" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText("Cliente desistiu")).toBeVisible();
    expect(c.produtos[0]?.quantidade).toBe(3);
  });

  test("anular pagamento exige motivo", async ({ page }) => {
    await vendaFeita(page);
    await page.goto("/vendas/v1");
    await page.getByRole("button", { name: "Anular pagamento" }).click();
    const d = page.getByRole("dialog");
    await d.getByRole("textbox").fill("Lancei errado");
    await d.getByRole("button", { name: "Anular pagamento" }).click();
    await expect(page.getByText(/Anulado/)).toBeVisible();
  });
});
