import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  CatalogoSimulado,
  entrar,
  irPara,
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

// Foto pequena de verdade (PNG 8 × 8) para o redesenho no aparelho.
const FOTO = {
  name: "anel.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4Mc0GK2IYWhIAMCBmgRvGorcAAAAASUVORK5CYII=",
    "base64",
  ),
};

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

test.describe("produtos", () => {
  test("CA-03: cadastra com os campos obrigatórios e aparece na busca, com estoque inicial", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    await simularSupabase(page, { catalogo: c });
    await entrar(page);
    // Orçamento de toques (6.4): Produtos → Cadastrar produto → categoria → divisão → Salvar.
    await irPara(page, "Produtos");
    await expect(
      page.getByRole("heading", { name: "Produtos", level: 1 }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Cadastrar produto" }).first().click();
    await expect(
      page.getByRole("heading", { name: "Cadastrar produto" }),
    ).toBeVisible();
    await semFalhasAxe(page);
    await page.getByLabel("Nome", { exact: true }).fill("Anel Solitário");
    await page.getByRole("radio", { name: "Joias" }).click();
    await page.getByRole("radio", { name: "Anéis" }).click();
    await page.getByLabel("Preço de venda").fill("89,90");
    await page.getByRole("button", { name: "Aumentar quantidade" }).click();
    await page.getByRole("button", { name: "Salvar produto" }).click();
    await expect(page.getByText("Produto salvo").first()).toBeVisible();
    expect(c.produtos[0]).toMatchObject({
      nome: "Anel Solitário",
      preco_venda: 8990,
      quantidade: 2,
      categoria_id: "c-aneis",
    });
    await page.getByRole("link", { name: "Ver produto" }).click();
    await expect(page.getByText("2 em estoque")).toBeVisible();
    await expect(
      page.getByText(/Cadastrado com 2 peças · ficaram 2/),
    ).toBeVisible();
    await irPara(page, "Produtos");
    await page.getByLabel("Buscar produto").fill("SOLITARIO");
    await expect(
      page.getByRole("link", { name: /Anel Solitário/ }),
    ).toBeVisible();
    expect(await semRolagemHorizontal(page)).toBe(true);
    await semFalhasAxe(page);
  });

  test("diz o que falta, sem salvar", async ({ page }) => {
    const c = await abrir(page, "/produtos/novo");
    await page.getByRole("button", { name: "Salvar produto" }).click();
    await expect(page.getByText("Falta o nome do produto.")).toBeVisible();
    await expect(page.getByText("Escolha a categoria.")).toBeVisible();
    await expect(page.getByText("Falta o preço de venda.")).toBeVisible();
    expect(c.produtos).toHaveLength(0);
    await semFalhasAxe(page);
  });

  test("sair de um formulário alterado pergunta antes", async ({ page }) => {
    await abrir(page, "/produtos/novo");
    await page.getByLabel("Nome", { exact: true }).fill("Brinco");
    await page.getByRole("button", { name: "← Voltar" }).click();
    await expect(
      page.getByRole("dialog", { name: "Sair sem salvar?" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Continuar preenchendo" }).click();
    await expect(page.getByLabel("Nome", { exact: true })).toHaveValue(
      "Brinco",
    );
    await page
      .getByRole("link", { name: "Vendas" })
      .locator("visible=true")
      .first()
      .click();
    await expect(
      page.getByRole("dialog", { name: "Sair sem salvar?" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sair sem salvar" }).click();
    await expect(page.getByRole("heading", { name: "Vendas" })).toBeVisible();
  });

  test("filtros Acabando e Acabou seguem a RN-12 (CA-07) e ficam no endereço", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    c.produto("Peça única", { quantidade: 1 });
    c.produto("Brinco com mínimo", { quantidade: 2, estoque_minimo: 2 });
    c.produto("Colar zerado", { quantidade: 0 });
    await abrir(page, "/produtos", c);
    await expect(page.getByRole("link", { name: /Peça única/ })).toBeVisible();
    await page.getByRole("radio", { name: "Acabando" }).click();
    await expect(
      page.getByRole("link", { name: /Brinco com mínimo/ }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Peça única/ })).toHaveCount(0);
    await expect(page).toHaveURL(/situacao=acabando/);
    await page.getByRole("radio", { name: "Acabou" }).click();
    await expect(
      page.getByRole("link", { name: /Colar zerado/ }),
    ).toBeVisible();
    await page.getByRole("link", { name: /Colar zerado/ }).click();
    await page.getByRole("button", { name: "← Voltar" }).click();
    await expect(page.getByRole("radio", { name: "Acabou" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test('contagem mostra "De 3 para 5" e grava um movimento', async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const p = c.produto("Anel contado", { quantidade: 3 });
    await abrir(page, `/produtos/${p.id}`, c);
    await page.getByRole("link", { name: "Ajustar estoque" }).click();
    await page.getByRole("radio", { name: "Contei e está diferente" }).click();
    await page
      .getByRole("button", { name: "Aumentar quantas você contou?" })
      .click();
    await page
      .getByRole("button", { name: "Aumentar quantas você contou?" })
      .click();
    await page.getByRole("button", { name: "Salvar ajuste" }).click();
    await expect(
      page.getByRole("dialog", { name: "De 3 para 5?" }),
    ).toBeVisible();
    await semFalhasAxe(page);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Salvar ajuste" })
      .click();
    await expect(page.getByText("Estoque salvo: 5 em estoque")).toBeVisible();
    await expect(
      page.getByText(/Contagem: mais 2 peças · ficaram 5/),
    ).toBeVisible();
    expect(c.produtos[0]?.quantidade).toBe(5);
  });

  test("CA-06: se outra tela vendeu antes de salvar a contagem, avisa e pede nova conferência", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const p = c.produto("Anel disputado", { quantidade: 3 });
    await abrir(page, `/produtos/${p.id}/estoque`, c);
    await page.getByRole("radio", { name: "Contei e está diferente" }).click();
    await page
      .getByRole("button", { name: "Diminuir quantas você contou?" })
      .click();
    c.vendaPorFora = { produto: p.id, quantidade: 1 };
    await page.getByRole("button", { name: "Salvar ajuste" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Salvar ajuste" })
      .click();
    await expect(
      page.getByText(
        /A quantidade desta peça mudou enquanto você conferia. Confira de novo. Agora: 2 peças./,
      ),
    ).toBeVisible();
    expect(c.produtos[0]?.historico.some((m) => m.tipo === "ajuste")).toBe(
      false,
    );
  });

  test("perda pede o motivo; diferença de 10 ou mais avisa no diálogo", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const p = c.produto("Brinco frágil", { quantidade: 12 });
    await abrir(page, `/produtos/${p.id}/estoque`, c);
    await page.getByRole("radio", { name: "Perdi ou quebrou" }).click();
    await page.getByRole("button", { name: "Salvar ajuste" }).click();
    await expect(
      page
        .getByText(
          "Conte o que aconteceu. Exemplo: quebrou, perdi, veio com defeito.",
        )
        .first(),
    ).toBeVisible();
    await page.getByRole("radio", { name: "Contei e está diferente" }).click();
    await page.getByRole("textbox", { name: "Quantas você contou?" }).fill("0");
    await page.getByRole("button", { name: "Salvar ajuste" }).click();
    await expect(
      page.getByText(
        "É uma diferença grande: 12 peças. Confira antes de salvar.",
      ),
    ).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Salvar ajuste" })
      .click();
    await expect(page.getByText("Estoque salvo: Acabou")).toBeVisible();
  });

  test("arquivar oferece Desfazer; produto sem uso pode ser excluído com confirmação", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const usado = c.produto("Anel vendido", { quantidade: 2 });
    usado.historico.unshift({
      id: "m",
      tipo: "venda",
      quantidade: -1,
      motivo: null,
      data: "2026-12-16",
      criado_em: "",
      ficaram: 1,
      cliente: null,
    });
    const novo = c.produto("Anel sem uso", { quantidade: 1 });
    await abrir(page, `/produtos/${usado.id}`, c);
    await expect(
      page.getByRole("button", { name: "Excluir produto" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Arquivar produto" }).click();
    await expect(
      page.getByText(/Produto arquivado\. Ele saiu da lista/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Desfazer" }).click();
    await expect(page.getByText("Produto de volta à lista.")).toBeVisible();
    expect(usado.ativo).toBe(true);
    await page.goto(`/produtos/${novo.id}`);
    await page.getByRole("button", { name: "Excluir produto" }).click();
    await expect(
      page.getByRole("dialog", { name: "Deseja excluir este produto?" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Não, manter o produto" }).click();
    await page.getByRole("button", { name: "Excluir produto" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Excluir produto" })
      .click();
    await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();
    expect(c.produtos.map((p) => p.nome)).toEqual(["Anel vendido"]);
  });

  test("duplicar copia tudo menos quantidade, código e foto, com o nome selecionado", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const p = c.produto("Colar veneziana", {
      quantidade: 4,
      codigo: "CV-1",
      material: "Prata 925",
      preco_venda: 12990,
      categoria_id: "c-brincos",
    });
    await abrir(page, `/produtos/${p.id}`, c);
    await page.getByRole("link", { name: "Duplicar" }).click();
    await expect(
      page.getByRole("heading", { name: "Cadastrar produto parecido" }),
    ).toBeVisible();
    const nome = page.getByLabel("Nome", { exact: true });
    await expect(nome).toHaveValue("Colar veneziana");
    await expect(nome).toBeFocused();
    await page.keyboard.type("Colar veneziana longo");
    await expect(page.getByLabel("Preço de venda")).toHaveValue("R$ 129,90");
    await page.getByRole("button", { name: "Salvar produto" }).click();
    await expect(page.getByText("Produto salvo").first()).toBeVisible();
    expect(c.produtos[1]).toMatchObject({
      nome: "Colar veneziana longo",
      material: "Prata 925",
      quantidade: 1,
      categoria_id: "c-brincos",
    });
    expect(c.produtos[1]?.codigo).not.toBe("CV-1");
  });

  test("foto: é reduzida, enviada depois de salvar e aparece no produto", async ({
    page,
  }) => {
    const c = await abrir(page, "/produtos/novo");
    await page
      .locator('input[type=file][accept^="image/jpeg"]')
      .setInputFiles(FOTO);
    await expect(
      page.getByRole("img", { name: "Foto escolhida" }),
    ).toBeVisible();
    await page.getByLabel("Nome", { exact: true }).fill("Anel com foto");
    await page.getByRole("radio", { name: "Outros" }).click();
    await page.getByLabel("Preço de venda").fill("50");
    await page.getByRole("button", { name: "Salvar produto" }).click();
    await expect(page.getByText("Produto salvo").first()).toBeVisible();
    expect(c.fotosEnviadas).toHaveLength(2);
    expect(c.fotosEnviadas[0]).toMatch(/\/p1001\/[0-9a-f-]{36}\.(webp|jpg)$/);
    expect(c.fotosEnviadas[1]).toMatch(/-mini\.(webp|jpg)$/);
    await page.getByRole("link", { name: "Ver produto" }).click();
    await expect(
      page.getByRole("img", { name: "Foto de Anel com foto" }),
    ).toBeVisible();
  });

  test("foto que falha não perde o produto e pode ser enviada de novo", async ({
    page,
  }) => {
    const c = new CatalogoSimulado();
    const p = c.produto("Anel sem foto", { quantidade: 1 });
    c.falharFoto = true;
    await abrir(page, `/produtos/${p.id}`, c);
    await page
      .locator('input[type=file][accept^="image/jpeg"]')
      .setInputFiles(FOTO);
    await expect(
      page.getByText(
        'Não consegui enviar a foto. O produto continua salvo. Toque em "Tentar de novo".',
      ),
    ).toBeVisible();
    c.falharFoto = false;
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.getByText("Foto salva")).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Foto de Anel sem foto" }),
    ).toBeVisible();
  });

  test("cadastro em série: escolhe a categoria uma vez e salva peça após peça", async ({
    page,
  }) => {
    const c = await abrir(page, "/produtos/serie");
    await page.getByRole("button", { name: "Começar a cadastrar" }).click();
    await expect(page.getByText("Escolha a categoria.")).toBeVisible();
    await page.getByRole("radio", { name: "Óculos de sol" }).click();
    await page.getByLabel("Material").fill("Acetato");
    await page.getByRole("button", { name: "Começar a cadastrar" }).click();
    for (const [nome, preco] of [
      ["Óculos gatinho", "159,90"],
      ["Óculos aviador", "189,90"],
    ] as const) {
      const campo = page.getByLabel("Nome", { exact: true });
      await expect(campo).toBeFocused();
      await campo.fill(nome);
      await page.getByLabel("Preço de venda").fill(preco);
      await page
        .getByRole("button", { name: "Salvar e ir para a próxima" })
        .click();
      await expect(page.getByText(nome).first()).toBeVisible();
    }
    await expect(page.getByText("2 peças salvas nesta série.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Corrigir" })).toHaveCount(2);
    expect(
      c.produtos.map((p) => [p.nome, p.categoria_id, p.material, p.quantidade]),
    ).toEqual([
      ["Óculos gatinho", "c-oculos", "Acetato", 1],
      ["Óculos aviador", "c-oculos", "Acetato", 1],
    ]);
    await semFalhasAxe(page);
    // "Corrigir" abre a edição; ao voltar, a série continua.
    await page.getByRole("link", { name: "Corrigir" }).first().click();
    await expect(
      page.getByRole("heading", { name: "Editar produto" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "← Voltar" }).click();
    await expect(page.getByText("2 peças salvas nesta série.")).toBeVisible();
  });

  test("categorias: cria uma divisão nova em Joias", async ({ page }) => {
    const c = await abrir(page, "/ajustes/categorias");
    await page.getByRole("button", { name: "Nova divisão em Joias" }).click();
    await page.getByLabel("Nome").fill("Piercings");
    await page.getByRole("button", { name: "Salvar categoria" }).click();
    await expect(page.getByText("Categoria salva")).toBeVisible();
    expect(c.categorias.at(-1)).toMatchObject({
      nome: "Piercings",
      categoria_pai_id: "c-joias",
    });
    await semFalhasAxe(page);
  });
});

test.describe("clientes", () => {
  test("cadastra só com o nome e o telefone; avisa repetido sem bloquear (RF-18, RN-26)", async ({
    page,
  }) => {
    const c = await abrir(page, "/clientes");
    await expect(
      page.getByText(
        /Você ainda não cadastrou clientes\. Comece por quem compra sempre/,
      ),
    ).toBeVisible();
    await page.getByRole("link", { name: "Cadastrar cliente" }).first().click();
    await page.getByLabel("Nome").fill("Maria Souza");
    await page.getByLabel("Telefone").fill("48 99999-0001");
    await page.getByLabel("Telefone").blur();
    await expect(page.getByLabel("Telefone")).toHaveValue("(48) 99999-0001");
    await semFalhasAxe(page);
    await page.getByRole("button", { name: "Salvar cliente" }).click();
    await expect(page.getByText("Cliente salvo")).toBeVisible();
    await expect(page.getByText("Não deve nada")).toBeVisible();
    expect(c.clientes[0]).toMatchObject({
      nome: "Maria Souza",
      telefone: "5548999990001",
      whatsapp: "5548999990001",
    });

    await page.goto("/clientes/novo");
    await page.getByLabel("Nome").fill("João Souza");
    await page.getByLabel("Telefone").fill("(48) 99999-0001");
    await page.getByLabel("Telefone").blur();
    await page.getByRole("button", { name: "Salvar cliente" }).click();
    await expect(
      page.getByText(
        "Já existe Maria Souza com este telefone. É a mesma pessoa?",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "São pessoas diferentes" }).click();
    await expect(
      page.getByRole("heading", { name: "João Souza" }),
    ).toBeVisible();
    expect(c.clientes).toHaveLength(2);
  });

  test("aniversário só com dia e mês, e erro claro quando o dia não existe", async ({
    page,
  }) => {
    const c = await abrir(page, "/clientes/novo");
    await page.getByLabel("Nome").fill("Ana Lima");
    await page.getByText("Mais informações (opcional)").click();
    await page.getByLabel("Aniversário").fill("31/02");
    await page.getByRole("button", { name: "Salvar cliente" }).click();
    await expect(
      page.getByText("Escreva dia e mês. Exemplo: 15/03 ou 15/03/1970"),
    ).toBeVisible();
    await page.getByLabel("Aniversário").fill("15/03");
    await page.getByRole("button", { name: "Salvar cliente" }).click();
    await expect(page.getByText("15 de março")).toBeVisible();
    expect(c.clientes[0]).toMatchObject({
      aniversario_dia: 15,
      aniversario_mes: 3,
      aniversario_ano: null,
    });
  });

  test("busca por telefone e arquiva com Desfazer", async ({ page }) => {
    const c = new CatalogoSimulado();
    c.clientes.push({
      id: "cl1",
      nome: "Beatriz Ramos",
      telefone: "5548988887777",
      whatsapp: null,
      email: null,
      aniversario_dia: null,
      aniversario_mes: null,
      aniversario_ano: null,
      endereco: null,
      observacoes: "Usa aro 16",
      aceita_mensagens: true,
      ativo: true,
      criado_em: "2026-12-01T12:00:00Z",
    });
    await abrir(page, "/clientes", c);
    await page.getByLabel("Buscar cliente").fill("8888-7777");
    await page.getByRole("link", { name: /Beatriz Ramos/ }).click();
    await expect(page.getByText("Usa aro 16")).toBeVisible();
    await page.getByRole("button", { name: "Arquivar cliente" }).click();
    await expect(
      page.getByText(/Cliente arquivado\. Saiu da lista/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Desfazer" }).click();
    await expect(page.getByText("Cliente de volta à lista.")).toBeVisible();
    expect(await semRolagemHorizontal(page)).toBe(true);
    await semFalhasAxe(page);
  });
});
