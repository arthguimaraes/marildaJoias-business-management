import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { entrar, semRolagemHorizontal, simularSupabase } from "./simulador";

const horasAtras = (h: number) =>
  new Date(Date.now() - h * 3_600_000).toISOString();

test.describe("cópia de segurança", () => {
  test("mostra que os dados estão protegidos e pede uma cópia", async ({
    page,
  }) => {
    const feita = horasAtras(2);
    await simularSupabase(page, {
      backup: {
        hoje: "2026-12-17",
        em_andamento: false,
        ultimo_verificado: { id: 1, concluido_em: feita, motivo: "automatico" },
        historico: [
          {
            id: 1,
            iniciado_em: feita,
            concluido_em: feita,
            motivo: "automatico",
            status: "verificado",
            tamanho_bytes: 5_000_000,
            imagens_total: 3,
          },
        ],
      },
    });
    let pedidos = 0;
    await page.route("**/api/backup", (route) => {
      pedidos++;
      return route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({ codigo: "BACKUP_ACIONADO" }),
      });
    });
    await entrar(page);
    await page.goto("/ajustes");
    await page.locator('[data-tour="ajustes-copia"]').click();
    await expect(page.getByText("Seus dados estão protegidos")).toBeVisible();
    await expect(page.getByText(/Você não precisa fazer nada/)).toBeVisible();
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
    await semRolagemHorizontal(page);
    await page.locator('[data-tour="copia-ver-anteriores"]').click();
    await expect(page.locator('[data-tour="copia-historico"]')).toContainText(
      "Conferida",
    );
    await page.locator('[data-tour="copia-fazer-agora"]').click();
    await expect.poll(() => pedidos).toBe(1);
  });

  test("cópia atrasada avisa que o suporte já sabe", async ({ page }) => {
    const velha = horasAtras(24 * 6);
    await simularSupabase(page, {
      backup: {
        hoje: "2026-12-17",
        em_andamento: false,
        ultimo_verificado: { id: 1, concluido_em: velha, motivo: "automatico" },
        historico: [],
      },
    });
    await page.route("**/api/backup", (route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({ codigo: "BACKUP_PEDIDO_RECENTE" }),
      }),
    );
    await entrar(page);
    await page.goto("/ajustes/copia");
    await expect(page.getByText(/O suporte já foi avisado/)).toBeVisible();
    await page.locator('[data-tour="copia-fazer-agora"]').click();
    await expect(page.getByText(/Espere uma hora/)).toBeVisible();
  });
});
