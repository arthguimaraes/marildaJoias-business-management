import { test } from "@playwright/test";
import { entrar, simularSupabase } from "./simulador";

// Capturas para revisão visual; só rodam com FOTOS=1.
test.skip(!process.env.FOTOS, "Só com FOTOS=1");

test("capturas da Fase 0", async ({ page }, info) => {
  const t = info.project.name;
  await simularSupabase(page, {
    perfil: { id: "p2", nome: "Marilda", papel: "suporte" },
  });
  await page.goto("/entrar");
  await page.getByLabel("Usuário").waitFor();
  await page.screenshot({
    path: `test-results/fotos/${t}-entrar.png`,
    fullPage: true,
  });
  await entrar(page);
  await page.getByRole("heading", { name: /^Olá/ }).waitFor();
  await page.screenshot({
    path: `test-results/fotos/${t}-inicio.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "Ajustes" }).first().click();
  await page.getByRole("heading", { name: "Ajustes" }).waitFor();
  await page.screenshot({
    path: `test-results/fotos/${t}-ajustes.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "Abrir diagnóstico" }).click();
  await page.getByText("Conferência geral: tudo certo").waitFor();
  await page.screenshot({
    path: `test-results/fotos/${t}-diagnostico.png`,
    fullPage: true,
  });
});
