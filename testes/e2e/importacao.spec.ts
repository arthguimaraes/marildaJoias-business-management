import { readFile } from "node:fs/promises";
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

async function enviarCsv(pagina: Page, nome: string, linhas: string[]) {
  await pagina.locator("input[type=file]").setInputFiles({
    name: nome,
    mimeType: "text/csv",
    buffer: Buffer.from(linhas.join("\n"), "utf8"),
  });
}

async function baixarModelo(pagina: Page, nomeEsperado: string) {
  const [download] = await Promise.all([
    pagina.waitForEvent("download"),
    pagina.getByRole("button", { name: "Baixar modelo" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(nomeEsperado);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 2).toString("utf8")).toBe("PK");
  expect(bytes.length).toBeGreaterThan(500);
}

test.describe("importação", () => {
  test("entradas levam à importação e baixam o modelo certo", async ({
    page,
  }) => {
    const c = await abrir(page, "/produtos");
    await page
      .getByRole("link", { name: "Trazer de uma planilha" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/importar\/produtos$/);
    await expect(
      page.getByRole("heading", { name: "Trazer produtos de uma planilha" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Tenho uma planilha" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Quero preencher uma planilha" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-arquivo"]')).toBeVisible();
    await expect(page.locator('[data-tour="importar-modelo"]')).toBeVisible();
    await semFalhasAxe(page);
    await baixarModelo(page, "modelo-produtos.xlsx");
    expect(await semRolagemHorizontal(page)).toBe(true);

    await page.goto("/clientes");
    await expect(
      page.getByText(/Você ainda não cadastrou clientes\./),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Trazer de uma planilha" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/importar\/clientes$/);
    await expect(
      page.getByRole("heading", { name: "Trazer clientes de uma planilha" }),
    ).toBeVisible();
    await baixarModelo(page, "modelo-clientes.xlsx");

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Vamos começar" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "traga seus produtos de uma planilha" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "traga suas clientes de uma planilha" }),
    ).toBeVisible();
    expect(c.produtos).toHaveLength(0);
  });

  test("CA-22 e CA-23: confere colunas, corrige linha, conclui e desfaz", async ({
    page,
  }) => {
    const c = await abrir(page, "/importar/produtos");
    await enviarCsv(page, "loja.csv", [
      "Nome;Categoria;Quanto custa;Quantidade",
      "Anel ouro;Anéis;150,00;2",
      "Brinco prata;Brincos;abc;3",
      "Colar fino;Anéis;80,00;1",
    ]);
    await expect(
      page.getByRole("heading", { name: "Conferir colunas da planilha" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-colunas"]')).toBeVisible();
    await expect(
      page.getByText("Qual coluna tem preço de venda?"),
    ).toBeVisible();
    await semFalhasAxe(page);
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(
      page.getByText("Escolha a coluna que tem preço de venda."),
    ).toBeVisible();
    await page.getByRole("radio", { name: /Quanto custa/ }).click();
    await page.getByRole("button", { name: "Continuar" }).click();

    await expect(
      page.getByRole("heading", { name: "Revisar planilha de produtos" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-resumo"]')).toHaveText(
      "2 prontos · 1 para corrigir · 0 parecem repetidos",
    );
    await expect(
      page.locator('[data-tour="importar-problemas"]'),
    ).toBeVisible();
    await expect(
      page.getByText("Cada linha mostra só o campo que precisa de atenção."),
    ).toBeVisible();
    const preco = page.getByLabel("Preço de venda");
    await expect(preco).toHaveCount(1);
    await expect(
      page.getByText("Preço de venda não parece um valor. Use 150 ou 150,90."),
    ).toBeVisible();
    await semFalhasAxe(page);
    await preco.fill("350,00");
    await expect(page.getByText("Tudo certo com esta linha.")).toBeVisible();
    await expect(page.locator('[data-tour="importar-resumo"]')).toHaveText(
      "3 prontos · 0 para corrigir · 0 parecem repetidos",
    );
    await page.getByRole("button", { name: "Revisar e concluir" }).click();

    await expect(
      page.getByRole("heading", { name: "Confirmar importação" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-frase-final"]')).toHaveText(
      "Vou cadastrar 3 produtos. Nada do que já existe será apagado.",
    );
    await expect(page.locator('[data-tour="importar-concluir"]')).toBeVisible();
    await semFalhasAxe(page);
    // Voltar pelo "← Voltar" continua na revisão, sem perder o que foi corrigido.
    await page
      .getByRole("button", { name: /Voltar$/ })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: "Revisar planilha de produtos" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Revisar e concluir" }).click();
    await expect(
      page.getByRole("heading", { name: "Confirmar importação" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Concluir importação" }).click();

    await expect(
      page.getByRole("heading", { name: "Importação concluída" }),
    ).toBeVisible();
    await expect(
      page.locator('[data-tour="importar-resultado"]'),
    ).toContainText("3 produtos cadastrados");
    await expect(
      page.getByRole("link", { name: "Ver produtos" }),
    ).toBeVisible();
    await semFalhasAxe(page);
    expect(c.produtos).toHaveLength(3);
    expect(c.produtos[0]).toMatchObject({
      nome: "Anel ouro",
      preco_venda: 15000,
      quantidade: 2,
      categoria_id: "c-aneis",
    });
    expect(c.produtos[1]).toMatchObject({
      nome: "Brinco prata",
      preco_venda: 35000,
      quantidade: 3,
      categoria_id: "c-brincos",
    });
    expect(c.produtos[2]).toMatchObject({
      nome: "Colar fino",
      preco_venda: 8000,
      quantidade: 1,
      categoria_id: "c-aneis",
    });

    await page
      .getByRole("button", { name: "Desfazer esta importação" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Desfazer esta importação?" }),
    ).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Desfazer esta importação" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Importação desfeita", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("3 itens voltaram ao que era antes."),
    ).toBeVisible();
    expect(c.produtos).toHaveLength(0);
    expect(await semRolagemHorizontal(page)).toBe(true);
  });

  test("ações em lote criam categorias e preenchem quantidade 1", async ({
    page,
  }) => {
    const c = await abrir(page, "/importar/produtos");
    await enviarCsv(page, "lote.csv", [
      "Nome;Categoria;Preço de venda;Quantidade",
      "Piercing aço;Piercings;35,00;",
      "Tornozeleira;Piercings;49,90;",
      "Anel novo;Anéis;120,00;1",
    ]);
    await expect(
      page.getByRole("heading", { name: "Revisar planilha de produtos" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-resumo"]')).toHaveText(
      "1 pronto · 2 para corrigir · 0 parecem repetidos",
    );
    await expect(
      page.getByText("Categorias que ainda não existem:"),
    ).toBeVisible();
    await expect(page.getByText("Piercings", { exact: true })).toBeVisible();
    await expect(
      page.getByText("2 linhas estão sem quantidade."),
    ).toBeVisible();
    await semFalhasAxe(page);

    await page
      .getByRole("button", { name: "Criar as categorias que faltam" })
      .click();
    await expect(page.getByText("Categoria criada: Piercings.")).toBeVisible();
    expect(c.categorias.filter((x) => x.nome === "Piercings")).toHaveLength(1);
    await expect(
      page.getByRole("button", { name: "Criar as categorias que faltam" }),
    ).toHaveCount(0);

    await page
      .getByRole("button", { name: "Usar quantidade 1 onde está vazio" })
      .click();
    await expect(
      page.getByText("2 linhas preenchidas com quantidade 1."),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-resumo"]')).toHaveText(
      "3 prontos · 0 para corrigir · 0 parecem repetidos",
    );
    await page.getByRole("button", { name: "Revisar e concluir" }).click();
    await expect(page.locator('[data-tour="importar-frase-final"]')).toHaveText(
      "Vou cadastrar 3 produtos. Nada do que já existe será apagado.",
    );
    await page.getByRole("button", { name: "Concluir importação" }).click();
    await expect(
      page.getByRole("heading", { name: "Importação concluída" }),
    ).toBeVisible();
    expect(c.produtos).toHaveLength(3);
    expect(c.produtos.map((p) => p.quantidade)).toEqual([1, 1, 1]);
    const piercing = c.produtos.find((p) => p.nome === "Piercing aço");
    const tornozeleira = c.produtos.find((p) => p.nome === "Tornozeleira");
    expect(piercing?.categoria_id).toBe(tornozeleira?.categoria_id);
    expect(c.categorias.filter((x) => x.nome === "Piercings")).toHaveLength(1);
  });

  test('repetidos: lado a lado, Somar ao estoque com "Fazer o mesmo", e desfazer mantém o que foi usado', async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const anel = c.produto("Anel Solitário", {
      codigo: "AN-1",
      preco_venda: 8990,
      quantidade: 2,
      categoria_id: "c-aneis",
      tamanho: "aro 16",
    });
    await abrir(page, "/importar/produtos", c);
    await enviarCsv(page, "repetidos.csv", [
      "Nome;Categoria;Preço de venda;Quantidade;Código;Tamanho",
      "Anel Solitário;Anéis;99,00;3;AN-1;aro 16",
      "Anel Solitário;Anéis;99,00;4;AN-1;aro 16",
      "Anel Novo;Anéis;50,00;1;;aro 16",
    ]);
    await expect(
      page.getByRole("heading", { name: "Revisar planilha de produtos" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-resumo"]')).toHaveText(
      "1 pronto · 0 para corrigir · 2 parecem repetidos",
    );
    await expect(
      page.locator('[data-tour="importar-repetidos"]'),
    ).toBeVisible();
    await expect(page.getByRole("region", { name: "Já existe" })).toHaveCount(
      2,
    );
    await expect(page.getByRole("region", { name: "Na planilha" })).toHaveCount(
      2,
    );
    const primeiro = page
      .locator("article")
      .filter({ has: page.getByRole("heading", { name: /^Linha 2 ·/ }) });
    const segundo = page
      .locator("article")
      .filter({ has: page.getByRole("heading", { name: /^Linha 3 ·/ }) });
    await expect(
      primeiro.getByRole("region", { name: "Já existe" }),
    ).toContainText("R$ 89,90");
    await expect(
      primeiro.getByRole("region", { name: "Na planilha" }),
    ).toContainText("R$ 99,00");
    await expect(
      primeiro.getByText("Tem o mesmo código de um produto que já existe."),
    ).toBeVisible();
    await semFalhasAxe(page);

    await primeiro.getByRole("radio", { name: "Somar ao estoque" }).click();
    await expect(
      primeiro.getByRole("button", { name: "Fazer o mesmo com os outros" }),
    ).toBeVisible();
    await expect(
      primeiro.getByText("Há mais 1 linha parecida sem decisão."),
    ).toBeVisible();
    await primeiro
      .getByRole("button", { name: "Fazer o mesmo com os outros" })
      .click();
    await expect(
      page.getByText("Decisão aplicada à outra linha."),
    ).toBeVisible();
    await expect(
      segundo.getByRole("radio", { name: "Somar ao estoque" }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(
      segundo.getByRole("radio", { name: "É outra peça, criar" }),
    ).toBeVisible();
    await expect(
      segundo.getByRole("radio", { name: "Atualizar os dados" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Revisar e concluir" }).click();
    await expect(page.locator('[data-tour="importar-frase-final"]')).toHaveText(
      "Vou cadastrar 1 produto e somar o estoque de 2 produtos. Nada do que já existe será apagado.",
    );
    await page.getByRole("button", { name: "Concluir importação" }).click();
    await expect(
      page.getByRole("heading", { name: "Importação concluída" }),
    ).toBeVisible();
    await expect(page.getByText("1 produto cadastrado")).toBeVisible();
    await expect(page.getByText("2 produtos com estoque somado")).toBeVisible();
    expect(c.produtos).toHaveLength(2);
    expect(anel.quantidade).toBe(9);
    expect(
      anel.historico.filter(
        (m) => m.tipo === "entrada" && m.motivo === "Importação de planilha",
      ),
    ).toHaveLength(2);

    // Se o estoque somado já foi usado, o desfazer mantém o produto e avisa.
    anel.quantidade = 2;
    await page
      .getByRole("button", { name: "Desfazer esta importação" })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Desfazer esta importação" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Importação desfeita", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("1 item voltou ao que era antes."),
    ).toBeVisible();
    await expect(page.getByText("Estes continuam cadastrados:")).toBeVisible();
    await expect(
      page.getByText(/o estoque já foi usado e continua cadastrado\./),
    ).toHaveCount(2);
    expect(c.produtos).toHaveLength(1);
  });

  test('repetidos: "É outra peça, criar" e Ignorar', async ({ page }) => {
    const c = new CatalogoSimulado();
    const existente = c.produto("Brinco argola", {
      codigo: "BR-1",
      preco_venda: 4500,
      quantidade: 1,
      categoria_id: "c-aneis",
    });
    await abrir(page, "/importar/produtos", c);
    await enviarCsv(page, "outra-peca.csv", [
      "Nome;Categoria;Preço de venda;Quantidade;Código",
      "Brinco argola;Anéis;45,00;5;BR-1",
      "Brinco argola;Anéis;45,00;2;BR-NOVO",
    ]);
    await expect(
      page.getByRole("heading", { name: "Revisar planilha de produtos" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-resumo"]')).toHaveText(
      "0 prontos · 0 para corrigir · 2 parecem repetidos",
    );
    const primeiro = page
      .locator("article")
      .filter({ has: page.getByRole("heading", { name: /^Linha 2 ·/ }) });
    const segundo = page
      .locator("article")
      .filter({ has: page.getByRole("heading", { name: /^Linha 3 ·/ }) });
    await primeiro.getByRole("radio", { name: "Ignorar" }).click();
    await expect(
      primeiro.getByRole("radio", { name: "Ignorar" }),
    ).toHaveAttribute("aria-checked", "true");
    await segundo.getByRole("radio", { name: "É outra peça, criar" }).click();
    await expect(
      segundo.getByRole("radio", { name: "É outra peça, criar" }),
    ).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Revisar e concluir" }).click();
    await expect(page.locator('[data-tour="importar-frase-final"]')).toHaveText(
      "Vou cadastrar 1 produto e ignorar 1 linha. Nada do que já existe será apagado.",
    );
    await page.getByRole("button", { name: "Concluir importação" }).click();
    await expect(
      page.getByRole("heading", { name: "Importação concluída" }),
    ).toBeVisible();
    await expect(page.getByText("1 produto cadastrado")).toBeVisible();
    await expect(page.getByText("1 linha ignorada")).toBeVisible();
    expect(c.produtos).toHaveLength(2);
    expect(existente.quantidade).toBe(1);
    const nova = c.produtos.find((p) => p.codigo === "BR-NOVO");
    expect(nova).toMatchObject({
      nome: "Brinco argola",
      quantidade: 2,
      preco_venda: 4500,
    });
  });

  test("clientes: pergunta o DDD, atualiza repetida com valor que já deve e desfaz", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const maria = c.cliente("Maria Souza", "5548999990001");
    await abrir(page, "/importar/clientes", c);
    await enviarCsv(page, "clientes.csv", [
      "Nome;Telefone;E-mail;Valor que já deve;Vencimento",
      "Maria Souza;(48) 99999-0001;maria@email.com;50,00;10/01/2027",
      "João Lima;99999-0002;;;",
    ]);
    await expect(
      page.getByRole("heading", { name: "Conferir colunas da planilha" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Falta o DDD dos telefones" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-colunas"]')).toBeVisible();
    await semFalhasAxe(page);
    await page.getByLabel("Qual o DDD desses telefones?").fill("48");
    await page.getByRole("button", { name: "Continuar" }).click();

    await expect(
      page.getByRole("heading", { name: "Revisar planilha de clientes" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-resumo"]')).toHaveText(
      "1 pronto · 0 para corrigir · 1 parece repetido",
    );
    await expect(
      page.locator('[data-tour="importar-repetidos"]'),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Tem o mesmo telefone e o mesmo nome de uma cliente que já existe.",
      ),
    ).toBeVisible();
    await semFalhasAxe(page);
    await page.getByRole("radio", { name: "Atualizar os dados" }).click();
    await expect(
      page.getByRole("radio", { name: "Atualizar os dados" }),
    ).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Revisar e concluir" }).click();
    await expect(page.locator('[data-tour="importar-frase-final"]')).toHaveText(
      "Vou cadastrar 1 cliente e atualizar os dados de 1 cliente. Nada do que já existe será apagado.",
    );
    await page.getByRole("button", { name: "Concluir importação" }).click();
    await expect(
      page.getByRole("heading", { name: "Importação concluída" }),
    ).toBeVisible();
    await expect(page.getByText("1 cliente cadastrado")).toBeVisible();
    await expect(page.getByText("1 cliente atualizado")).toBeVisible();
    expect(c.clientes).toHaveLength(2);
    expect(maria.email).toBe("maria@email.com");
    expect(c.clientes.find((x) => x.nome === "João Lima")?.telefone).toBe(
      "5548999990002",
    );
    expect(c.vendas).toHaveLength(1);
    expect(c.vendas[0]).toMatchObject({
      cliente_id: maria.id,
      total: 5000,
      tipo: "saldo_anterior",
    });

    await page
      .getByRole("button", { name: "Desfazer esta importação" })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Desfazer esta importação" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Importação desfeita", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("2 itens voltaram ao que era antes."),
    ).toBeVisible();
    expect(c.clientes).toHaveLength(1);
    expect(maria.email).toBeNull();
    expect(c.vendas).toHaveLength(0);
  });

  test("retoma a revisão ao voltar e descarta quando não quiser continuar", async ({
    page,
  }) => {
    const c = await abrir(page, "/importar/produtos");
    await enviarCsv(page, "retomada.csv", [
      "Nome;Categoria;Preço de venda;Quantidade",
      "Anel retomada;Anéis;100,00;2",
    ]);
    await expect(
      page.getByRole("heading", { name: "Revisar planilha de produtos" }),
    ).toBeVisible();

    await page.goto("/importar/produtos");
    await expect(
      page.getByRole("heading", { name: "Você tem uma planilha em revisão." }),
    ).toBeVisible();
    await expect(page.getByText("Arquivo: retomada.csv")).toBeVisible();
    await expect(
      page.getByText(/Planilha de produtos com 1 linha\./),
    ).toBeVisible();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(
      page.getByRole("heading", { name: "Revisar planilha de produtos" }),
    ).toBeVisible();
    await expect(page.locator('[data-tour="importar-resumo"]')).toHaveText(
      "1 pronto · 0 para corrigir · 0 parecem repetidos",
    );

    await page.goto("/importar/produtos");
    await expect(
      page.getByRole("heading", { name: "Você tem uma planilha em revisão." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Descartar" }).click();
    await expect(
      page.getByRole("dialog", { name: "Descartar esta planilha?" }),
    ).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Descartar planilha" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Você tem uma planilha em revisão." }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Tenho uma planilha" }),
    ).toBeVisible();
    expect(c.importacoes[0]?.status).toBe("descartada");
    expect(c.produtos).toHaveLength(0);
  });

  test("avisa quando a planilha está sem linhas ou passa de 5 MB", async ({
    page,
  }) => {
    const c = await abrir(page, "/importar/produtos");
    await enviarCsv(page, "vazia.csv", [
      "Nome;Categoria;Preço de venda;Quantidade",
    ]);
    await expect(
      page.getByText(
        "A planilha não tem nenhuma linha para importar. Preencha abaixo do cabeçalho e tente de novo.",
      ),
    ).toBeVisible();
    await page.locator("input[type=file]").setInputFiles({
      name: "grande.csv",
      mimeType: "text/csv",
      buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 97),
    });
    await expect(
      page.getByText(
        "Esta planilha tem mais de 5 MB. Divida em partes menores e importe uma de cada vez.",
      ),
    ).toBeVisible();
    expect(c.importacoes).toHaveLength(0);
  });
});
