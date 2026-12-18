import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  CatalogoSimulado,
  entrar,
  semRolagemHorizontal,
  simularSupabase,
} from "./simulador";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("cuidados com o cadastro (RF-19, RF-61)", () => {
  test("dona junta dois cadastros parecidos", async ({ page }) => {
    const c = new CatalogoSimulado();
    const ana = c.cliente("Ana Maria Souza", "48911112222");
    c.cliente("Ana Maria Souza", "48911112222");
    await simularSupabase(page, { catalogo: c });
    await entrar(page);
    await page.goto(`/clientes/${ana.id}`);
    await expect(
      page.getByRole("heading", { name: "Cadastros parecidos" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Remover dados pessoais" }),
    ).toHaveCount(0);
    await page.waitForTimeout(160); // deixa a tela terminar de aparecer (150 ms) antes de medir o contraste
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".tela-entrando")].every(
        (e) => getComputedStyle(e).opacity === "1",
      ),
    );
    const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
    await page.getByRole("button", { name: "Juntar com este" }).click();
    await page.getByRole("button", { name: "Juntar os cadastros" }).click();
    await expect(page.getByText(/Cadastros juntados/)).toBeVisible();
    expect(c.clientes[1]?.ativo).toBe(false);
    expect(await semRolagemHorizontal(page)).toBe(true);
  });

  test("suporte remove os dados pessoais", async ({ page }) => {
    const c = new CatalogoSimulado();
    const ana = c.cliente("Bia Lima", "48933334444");
    await simularSupabase(page, {
      catalogo: c,
      perfil: { id: "p2", nome: "Arthur", papel: "suporte" },
    });
    await entrar(page);
    await page.goto(`/clientes/${ana.id}`);
    await page.getByRole("button", { name: "Remover dados pessoais" }).click();
    await page.waitForTimeout(160); // deixa a tela terminar de aparecer (150 ms) antes de medir o contraste
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".tela-entrando")].every(
        (e) => getComputedStyle(e).opacity === "1",
      ),
    );
    const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
    await page.getByRole("button", { name: "Remover os dados" }).click();
    await expect(page.getByText(/Dados pessoais removidos/)).toBeVisible();
    expect(c.clientes[0]?.nome).toBe("Cliente removida nº 1");
  });
});
