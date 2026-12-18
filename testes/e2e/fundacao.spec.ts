import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  entrar,
  irPara,
  semRolagemHorizontal,
  simularSupabase,
} from "./simulador";

async function semFalhasAxe(pagina: import("@playwright/test").Page) {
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

test("entra e vê o Início, com navegação do tamanho certo", async ({
  page,
}, info) => {
  await simularSupabase(page);
  await entrar(page);
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  await expect(
    page.getByText(/(Bom dia|Boa tarde|Boa noite), Marilda!/),
  ).toBeVisible();
  const celular = info.project.name.endsWith("-390");
  const lateral = page.locator('aside[aria-label="Menu"]');
  if (celular) await expect(lateral).toBeHidden();
  else await expect(lateral).toBeVisible();
  expect(await semRolagemHorizontal(page)).toBe(true);
  await semFalhasAxe(page);
});

test("CA-02: sessão continua ao reabrir", async ({ page }) => {
  await simularSupabase(page);
  await entrar(page);
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  await expect(page.getByLabel("Usuário")).toHaveCount(0);
});

test("senha errada explica o que fazer e lembra o e-mail", async ({ page }) => {
  await simularSupabase(page);
  await entrar(page, "errada");
  await expect(
    page.getByText("Usuário ou senha não conferem. Confira e tente de novo."),
  ).toBeVisible();
  await semFalhasAxe(page);
});

test("campos vazios dizem o que falta", async ({ page }) => {
  await simularSupabase(page);
  await page.goto("/entrar");
  await page.getByRole("button", { name: "Entrar no sistema" }).click();
  await expect(page.getByText("Falta o usuário.")).toBeVisible();
  await expect(page.getByText("Falta a senha.")).toBeVisible();
});

test("conta sem perfil não vê o sistema (CA-01 na tela)", async ({ page }) => {
  await simularSupabase(page, { perfil: null });
  await entrar(page);
  await expect(
    page.getByRole("heading", { name: "Seu acesso ainda não está liberado" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Olá/ })).toHaveCount(0);
});

test("esqueci a senha mostra o suporte", async ({ page }) => {
  await simularSupabase(page);
  await page.goto("/entrar");
  await page.getByRole("link", { name: "Esqueci a senha" }).click();
  await expect(
    page.getByRole("link", { name: "Chamar o suporte no WhatsApp" }),
  ).toHaveAttribute("href", "https://wa.me/5548999990000");
  await semFalhasAxe(page);
});

test("sem internet mostra a faixa (12.7)", async ({ page, context }) => {
  await simularSupabase(page);
  await entrar(page);
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  await context.setOffline(true);
  await expect(
    page.getByText(
      "Sem internet. Você pode continuar preenchendo. Para salvar, espere a conexão voltar.",
    ),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("Sem internet.", { exact: false })).toHaveCount(
    0,
  );
});

test("tamanho Muito grande não corta nem rola para o lado (CA-39)", async ({
  page,
}) => {
  await simularSupabase(page);
  await entrar(page);
  await irPara(page, "Ajustes");
  await page.getByRole("radio", { name: "Muito grande" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-tamanho-texto",
    "muito-grande",
  );
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await semRolagemHorizontal(page)).toBe(true);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute(
    "data-tamanho-texto",
    "muito-grande",
  );
  await semFalhasAxe(page);
});

test("dona não vê o Diagnóstico", async ({ page }) => {
  await simularSupabase(page);
  await entrar(page);
  await irPara(page, "Ajustes");
  await expect(
    page.getByRole("link", { name: "Abrir diagnóstico" }),
  ).toHaveCount(0);
  await page.goto("/ajustes/diagnostico");
  await expect(page.getByRole("heading", { name: "Ajustes" })).toBeVisible();
});

test("suporte abre o Diagnóstico e mede o tempo até o banco", async ({
  page,
}) => {
  await simularSupabase(page, {
    perfil: { id: "p2", nome: "Arthur", papel: "suporte" },
  });
  await entrar(page);
  await irPara(page, "Ajustes");
  await page.getByRole("link", { name: "Abrir diagnóstico" }).click();
  await expect(page.getByText("Conferência geral: tudo certo")).toBeVisible();
  await page.getByRole("button", { name: "Medir tempo até o banco" }).click();
  await expect(page.getByText("Mediana (10 chamadas)")).toBeVisible();
  await expect(page.getByText("3 foto(s)", { exact: false })).toBeVisible();
  expect(await semRolagemHorizontal(page)).toBe(true);
  await semFalhasAxe(page);
});

test("sair volta para Entrar; sair de todos pede confirmação", async ({
  page,
}) => {
  await simularSupabase(page);
  await entrar(page);
  await irPara(page, "Ajustes");
  await page
    .getByRole("button", { name: "Sair de todos os aparelhos" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Não, continuar aqui" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Sair deste aparelho" }).click();
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
});

test("teclado: dá para entrar só com Tab e Enter (RNF-04)", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName === "webkit",
    "Safari só move o foco entre campos por Tab com a opção do sistema ligada",
  );
  await simularSupabase(page);
  await page.goto("/entrar");
  await expect(page.getByLabel("Usuário")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Usuário")).toBeFocused();
  await page.keyboard.type("dona@teste.com");
  await page.keyboard.press("Tab");
  await page.keyboard.type("tres palavras faceis");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
});
