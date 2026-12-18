import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { entrar, semRolagemHorizontal, simularSupabase } from "./simulador";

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

test.describe("tutoriais e ajuda (15)", () => {
  test("T-00 abre no primeiro acesso e percorre todos os passos até o fim", async ({
    page,
  }) => {
    await simularSupabase(page, { tutoriais: [] });
    await entrar(page);
    const balao = page.getByRole("dialog", { name: "Boas-vindas" });
    await expect(balao).toBeVisible();
    await semFalhasAxe(page);
    await balao.getByRole("button", { name: "Vamos lá" }).click();
    for (const titulo of ["Nova venda", "Clientes", "Produtos", "Ajuda"]) {
      const d = page.getByRole("dialog", { name: titulo });
      // "A receber" pode ser pulado quando o alvo não está na tela.
      const atual = page.getByRole("dialog", { name: "A receber" });
      if (await atual.isVisible())
        await atual.getByRole("button", { name: "Avançar" }).click();
      await expect(d).toBeVisible();
      expect(await semRolagemHorizontal(page)).toBe(true);
      await d.getByRole("button", { name: "Avançar" }).click();
    }
    const fim = page.getByRole("dialog", { name: "Pronto!" });
    await expect(fim).toBeVisible();
    await fim.getByRole("button", { name: "Depois" }).click();
    await expect(page.getByRole("dialog", { name: "Pronto!" })).toBeHidden();
  });

  test("Sair do tutorial pede confirmação e pode continuar", async ({
    page,
  }) => {
    await simularSupabase(page, { tutoriais: [] });
    await entrar(page);
    await page
      .getByRole("dialog", { name: "Boas-vindas" })
      .getByRole("button", { name: "Vamos lá" })
      .click();
    await page.getByRole("button", { name: "Sair do tutorial" }).click();
    await page.getByRole("button", { name: "Continuar o tutorial" }).click();
    await expect(
      page.getByRole("dialog", { name: "Nova venda" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sair do tutorial" }).click();
    await page
      .getByRole("dialog", { name: "Sair do tutorial?" })
      .getByRole("button", { name: "Sair do tutorial" })
      .click();
    await expect(page.getByRole("dialog", { name: "Nova venda" })).toBeHidden();
  });

  test("página de Ajuda: busca, perguntas e acessibilidade", async ({
    page,
  }) => {
    await simularSupabase(page);
    await entrar(page);
    await page
      .getByRole("link", { name: "Ajuda" })
      .locator("visible=true")
      .first()
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Ajuda" }),
    ).toBeVisible();
    await semFalhasAxe(page);
    expect(await semRolagemHorizontal(page)).toBe(true);
    await page
      .getByRole("searchbox", { name: /O que você quer saber/ })
      .fill("fiado");
    await expect(
      page.getByText("A cliente pagou só uma parte").first(),
    ).toBeVisible();
  });
});
