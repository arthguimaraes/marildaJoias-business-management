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

async function comDivida(pagina: Page) {
  const c = new CatalogoSimulado();
  const ana = c.cliente("Ana Maria Souza");
  c.divida(ana, [
    { vencimento: "2026-01-10", valor: 5000 },
    { vencimento: "2030-01-10", valor: 5000 },
  ]);
  await simularSupabase(pagina, { catalogo: c });
  await entrar(pagina);
  await expect(pagina.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  return { c, ana };
}

test.describe("a receber", () => {
  test("lista mostra o que falta, com atrasados e lembrete no WhatsApp", async ({
    page,
  }) => {
    await comDivida(page);
    await page.goto("/a-receber");
    await expect(
      page.getByRole("heading", { name: "A receber" }),
    ).toBeVisible();
    await expect(page.getByText("Atrasados")).toBeVisible();
    await expect(page.getByText("Ana Maria Souza").first()).toBeVisible();
    const zap = page.getByRole("link", { name: "Lembrar no WhatsApp" }).first();
    await expect(zap).toHaveAttribute(
      "href",
      /wa\.me\/5548999990000\?text=.*Ana/,
    );
    await semFalhasAxe(page);
    await semRolagemHorizontal(page);
  });

  test("receber pagamento quita a parcela mais antiga primeiro", async ({
    page,
  }) => {
    const { c } = await comDivida(page);
    await page.goto("/a-receber");
    await page
      .getByRole("link", { name: "Receber", exact: true })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: "Receber pagamento" }),
    ).toBeVisible();
    await page.getByLabel("Quanto ela pagou?").fill("60,00");
    await page.getByRole("radio", { name: "Dinheiro" }).check();
    await expect(page.getByText("Como vai ficar")).toBeVisible();
    await semFalhasAxe(page);
    await semRolagemHorizontal(page);
    await page.getByRole("button", { name: "Anotar pagamento" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Anotar pagamento" })
      .click();
    await expect(
      page.getByText(
        /Pagamento de R\$\s?60,00 anotado\. Ainda deve R\$\s?40,00\./,
      ),
    ).toBeVisible();
    const v = c.vendas[0] as { parcelas: { pendente: number }[] };
    expect(v.parcelas.map((p) => p.pendente)).toEqual([0, 4000]);
  });

  test("valor acima do que ela deve é recusado com explicação", async ({
    page,
  }) => {
    await comDivida(page);
    await page.goto("/receber/c1");
    await page.getByLabel("Quanto ela pagou?").fill("150,00");
    await page.getByRole("radio", { name: "Dinheiro" }).check();
    await page.getByRole("button", { name: "Anotar pagamento" }).click();
    const d = page.getByRole("dialog");
    if (await d.count())
      await d.getByRole("button", { name: "Anotar pagamento" }).click();
    await expect(page.getByText(/R\$\s?100,00/).first()).toBeVisible();
    await expect(page).toHaveURL(/\/receber\/c1$/);
  });

  test("anotar dívida antiga divide em parcelas", async ({ page }) => {
    const c = new CatalogoSimulado();
    c.cliente("Beatriz Lima");
    await simularSupabase(page, { catalogo: c });
    await entrar(page);
    await page.goto("/a-receber");
    await page.getByRole("link", { name: "Anotar dívida antiga" }).click();
    await expect(
      page.getByRole("heading", { name: "Anotar dívida antiga" }),
    ).toBeVisible();
    await page.getByLabel("De quem é a dívida?").fill("Beat");
    await page
      .getByRole("button", { name: /Beatriz Lima/ })
      .first()
      .click();
    await page.getByLabel("Quanto ela devia?").fill("90,00");
    await page
      .getByRole("button", {
        name: "Aumentar em quantas parcelas ela vai pagar?",
      })
      .click({ clickCount: 2 });
    await semFalhasAxe(page);
    await semRolagemHorizontal(page);
    await page.getByRole("button", { name: "Anotar dívida" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Anotar dívida" })
      .click();
    await expect(
      page.getByText(/Dívida antiga de R\$\s?90,00 anotada\./),
    ).toBeVisible();
    const v = c.vendas[0] as { total: number; parcelas: unknown[] };
    expect(v.total).toBe(9000);
    expect(v.parcelas).toHaveLength(3);
  });

  test("ficha da cliente mostra o que ela deve", async ({ page }) => {
    await comDivida(page);
    await page.goto("/clientes/c1");
    await expect(page.getByText(/R\$\s?100,00/).first()).toBeVisible();
    await semFalhasAxe(page);
    await semRolagemHorizontal(page);
  });

  test("no celular, Mais leva a A receber", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium-390", "só no celular");
    await comDivida(page);
    await page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Mais" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Mais", level: 1 }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "A receber", exact: true })
      .locator("visible=true")
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: "A receber" }),
    ).toBeVisible();
  });
});
