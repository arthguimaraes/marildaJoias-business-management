import { expect, test } from "@playwright/test";
import { entrar, simularSupabase } from "./simulador";

test.setTimeout(180_000);
test("todo tutorial aberto pela Ajuda mostra o balão depois do 1º passo", async ({ page }) => {
  await simularSupabase(page);
  await entrar(page);
  await page.locator('[data-tour="botao-ajuda"]:visible').first().click();
  await page.locator('[data-tour^="ajuda-comecar-"]').first().waitFor();
  const ids = await page.locator('[data-tour^="ajuda-comecar-"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-tour")));
  for (const id of ids) {
    await page.locator('[data-tour="botao-ajuda"]:visible').first().click();
    await page.locator(`[data-tour="${id}"]`).click();
    const balao = page.locator('[data-tour="tutorial-balao"]');
    await expect(balao, `${id} passo 1`).toBeVisible({ timeout: 20_000 });
    // Alvo que não existe (ex.: tela com erro): o tutorial encerra com aviso e botão "Entendi".
    const entendi = balao.locator('[data-tour="tutorial-entendi"]');
    if (await entendi.isVisible()) { await entendi.click(); await expect(balao).toBeHidden(); continue; }
    await balao.locator('[data-tour="tutorial-botao-0"], [data-tour="tutorial-avancar"]').first().click();
    await page.waitForTimeout(500);
    // Fim do tutorial (último passo): nada dele fica na tela.
    if ((await page.locator('[data-tour^="tutorial-"]').count()) === 0) continue;
    await expect(page.locator('[data-tour="tutorial-balao"], [data-tour="tutorial-procurando"]').first(), `${id} sem tela cinza`).toBeVisible();
    await expect(balao, `${id} passo 2`).toBeVisible({ timeout: 20_000 });
    const fora = await balao.evaluate((b) => { const r = b.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth; });
    expect(fora, `${id} passo 2 na tela`).toBe(false);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Sair do tutorial" }).last().click();
  }
});
