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

async function abrir(
  pagina: Page,
  caminho: string,
  catalogo = new CatalogoSimulado(),
) {
  await simularSupabase(pagina, { catalogo });
  await entrar(pagina);
  await expect(pagina.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  await pagina.goto(caminho);
  return catalogo;
}

function comPecas() {
  const c = new CatalogoSimulado();
  c.produto("Anel solitário prata", { quantidade: 3, preco_venda: 10000 });
  c.produto("Brinco argola", { quantidade: 0, preco_venda: 5000 });
  c.clientes.push({
    id: "cl-1",
    nome: "Maria Souza",
    telefone: "5548999990001",
    whatsapp: "5548999990001",
    email: null,
    aniversario_dia: null,
    aniversario_mes: null,
    aniversario_ano: null,
    endereco: null,
    observacoes: null,
    aceita_mensagens: true,
    ativo: true,
    criado_em: "2026-12-17T12:00:00Z",
  });
  return c;
}

async function porPeca(pagina: Page, texto: string) {
  await pagina.getByLabel("Buscar peça").fill(texto);
  await pagina
    .getByRole("button", { name: new RegExp(texto) })
    .first()
    .click();
}

test.describe("vendas", () => {
  test("venda à vista em dinheiro: confirma, baixa o estoque e mostra Venda salva", async ({
    page,
  }) => {
    const c = await abrir(page, "/vendas/nova", comPecas());
    await porPeca(page, "Anel");
    await expect(
      page.getByRole("list", { name: "Peças da venda" }),
    ).toContainText("Anel solitário prata");
    await page.getByRole("radio", { name: "Pagou tudo agora" }).check();
    await page.getByRole("radio", { name: "Dinheiro" }).check();
    await semFalhasAxe(page);
    await semRolagemHorizontal(page);
    await page.getByRole("button", { name: "Confirmar venda" }).click();
    const dialogo = page.getByRole("dialog", { name: "Confirmar venda" });
    await expect(dialogo).toContainText("R$ 100,00");
    await dialogo.getByRole("button", { name: "Confirmar" }).click();
    await expect(page).toHaveURL(/\/vendas\/v1\/salva$/);
    await semFalhasAxe(page);
    expect(c.produtos[0]?.quantidade).toBe(2);
  });

  test("peça que acabou pede confirmação antes de vender", async ({ page }) => {
    const c = await abrir(page, "/vendas/nova", comPecas());
    await porPeca(page, "Brinco");
    await expect(page.getByText("No sistema, esta peça acabou.")).toBeVisible();
    await page.getByRole("radio", { name: "Pagou tudo agora" }).check();
    await page.getByRole("radio", { name: "Pix" }).check();
    await page.getByRole("button", { name: "Confirmar venda" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page
      .getByLabel("A peça está aqui. Vender assim mesmo e corrigir o estoque.")
      .check();
    await page.getByRole("button", { name: "Confirmar venda" }).click();
    await page
      .getByRole("dialog", { name: "Confirmar venda" })
      .getByRole("button", { name: "Confirmar" })
      .click();
    await expect(page).toHaveURL(/\/salva$/);
    expect(c.vendas).toHaveLength(1);
  });

  test("crediário em parcelas para uma cliente", async ({ page }) => {
    const c = await abrir(page, "/vendas/nova", comPecas());
    await porPeca(page, "Anel");
    await page.getByLabel("Buscar cliente").fill("Maria");
    await page
      .getByRole("button", { name: /Maria Souza/ })
      .first()
      .click();
    await page.getByRole("radio", { name: "Vai pagar depois" }).check();
    await page.getByRole("radio", { name: "Em parcelas" }).check();
    await semFalhasAxe(page);
    await page.getByRole("button", { name: "Confirmar venda" }).click();
    await page
      .getByRole("dialog", { name: "Confirmar venda" })
      .getByRole("button", { name: "Confirmar" })
      .click();
    await expect(page).toHaveURL(/\/salva$/);
    const v = c.vendas[0] as {
      parcelas: { valor: number }[];
      saldo: number;
      cliente: string;
    };
    expect(v.cliente).toBe("Maria Souza");
    expect(v.saldo).toBe(10000);
    expect(v.parcelas.map((p) => p.valor)).toEqual([5000, 5000]);
  });

  test("rascunho continua depois de recarregar", async ({ page }) => {
    await abrir(page, "/vendas/nova", comPecas());
    await porPeca(page, "Anel");
    await page.reload();
    await expect(
      page.getByText("Continuando a venda que você começou."),
    ).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Peças da venda" }),
    ).toContainText("Anel solitário prata");
    await page.getByRole("button", { name: "Começar outra venda" }).click();
    await expect(
      page.getByRole("list", { name: "Peças da venda" }),
    ).toHaveCount(0);
  });

  test("desfazer a venda devolve as peças ao estoque", async ({ page }) => {
    const c = await abrir(page, "/vendas/nova", comPecas());
    await porPeca(page, "Anel");
    await page.getByRole("radio", { name: "Pagou tudo agora" }).check();
    await page.getByRole("radio", { name: "Dinheiro" }).check();
    await page.getByRole("button", { name: "Confirmar venda" }).click();
    await page
      .getByRole("dialog", { name: "Confirmar venda" })
      .getByRole("button", { name: "Confirmar" })
      .click();
    await page.getByRole("button", { name: "Desfazer venda" }).click();
    const d = page.getByRole("dialog", { name: "Desfazer a venda nº 1?" });
    await expect(d).toContainText("As peças voltam para o estoque");
    await d.getByRole("button", { name: /Desfazer/ }).click();
    await expect(page.getByText("Venda nº 1 desfeita")).toBeVisible();
    expect(c.produtos[0]?.quantidade).toBe(3);
    expect(c.vendas).toHaveLength(0);
  });

  test("cabe na tela do celular sem rolagem para o lado", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, "/vendas/nova", comPecas());
    await porPeca(page, "Anel");
    await semRolagemHorizontal(page);
    await semFalhasAxe(page);
  });
});
