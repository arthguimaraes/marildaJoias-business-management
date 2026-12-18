import type { Page, Route } from "@playwright/test";
import { CatalogoSimulado } from "./simulador-catalogo";

export { CatalogoSimulado };

/**
 * Simula o Supabase nos testes de interface: login e funções do banco. Só para verificar telas;
 * as regras de acesso são testadas no banco de verdade (testes/banco).
 */
export interface Simulacao {
  senhaCerta?: string;
  perfil?: { id: string; nome: string; papel: "dona" | "suporte" } | null;
  catalogo?: CatalogoSimulado;
  /** Resposta de situacao_backup (14.9). */
  backup?: unknown;
  /** Progresso dos tutoriais (15.2). Por padrão, T-00 já dispensado. */
  tutoriais?: {
    tutorial: string;
    versao: number;
    passo: number;
    status: string;
  }[];
}

// Quadrado de 1 px em PNG, para as fotos servidas pelo simulador.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

function jwt(sub: string): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, exp, role: "authenticated", aud: "authenticated" })}.assinatura`;
}

export async function simularSupabase(
  pagina: Page,
  s: Simulacao = {},
): Promise<CatalogoSimulado> {
  const catalogo = s.catalogo ?? new CatalogoSimulado();
  const senha = s.senhaCerta ?? "tres palavras faceis";
  const perfil =
    s.perfil === undefined
      ? { id: "p1", nome: "Marilda", papel: "dona" as const }
      : s.perfil;
  const json = (route: Route, status: number, corpo: unknown) =>
    route.fulfill({
      status,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify(corpo),
    });

  await pagina.route("https://simulado.supabase.test/**", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "*",
        },
      });
    }
    const url = new URL(req.url());
    if (url.pathname === "/auth/v1/token") {
      const corpo = req.postDataJSON() as { password?: string };
      if (corpo.password !== senha)
        return json(route, 400, {
          code: "invalid_credentials",
          error_code: "invalid_credentials",
          msg: "Invalid login credentials",
        });
      const agora = Math.floor(Date.now() / 1000);
      return json(route, 200, {
        access_token: jwt("u1"),
        token_type: "bearer",
        expires_in: 3600,
        expires_at: agora + 3600,
        refresh_token: "r1",
        user: {
          id: "u1",
          aud: "authenticated",
          role: "authenticated",
          email: "dona@teste.com",
          app_metadata: {},
          user_metadata: {},
          created_at: new Date().toISOString(),
        },
      });
    }
    if (url.pathname === "/auth/v1/logout")
      return route.fulfill({
        status: 204,
        headers: { "access-control-allow-origin": "*" },
      });
    if (url.pathname === "/rest/v1/rpc/meu_perfil") {
      return perfil
        ? json(route, 200, [perfil])
        : json(route, 400, { code: "P0001", message: "SEM_ACESSO" });
    }
    if (url.pathname === "/rest/v1/rpc/ping")
      return json(route, 200, new Date().toISOString());
    if (url.pathname === "/rest/v1/rpc/diagnostico_basico") {
      if (perfil?.papel !== "suporte")
        return json(route, 400, { code: "P0001", message: "SEM_PERMISSAO" });
      return json(route, 200, {
        versao_banco: "17.12",
        hoje: "2026-12-17",
        tamanho_banco_bytes: 12_000_000,
        contagens: {
          produtos: 0,
          clientes: 0,
          vendas: 0,
          recebimentos: 0,
          movimentos_estoque: 0,
        },
        ultimo_backup: null,
        integridade_total: 0,
        integridade_problemas: [],
      });
    }
    if (url.pathname === "/rest/v1/rpc/situacao_backup") {
      return json(
        route,
        200,
        s.backup ?? {
          hoje: "2026-12-17",
          ultimo_verificado: null,
          em_andamento: false,
          historico: [],
        },
      );
    }
    if (url.pathname === "/rest/v1/rpc/listar_progresso_tutoriais") {
      return json(
        route,
        200,
        s.tutoriais ?? [
          {
            tutorial: "T-00",
            versao: 1,
            passo: 0,
            status: "dispensado",
            atualizado_em: "2026-12-17T10:00:00Z",
          },
        ],
      );
    }
    if (url.pathname === "/rest/v1/rpc/salvar_progresso_tutorial")
      return json(route, 200, null);
    if (url.pathname.startsWith("/storage/v1/object/public/")) {
      return route.fulfill({
        status: 200,
        contentType: "image/png",
        headers: { "access-control-allow-origin": "*" },
        body: PIXEL,
      });
    }
    if (
      url.pathname.startsWith("/storage/v1/object/produtos/") &&
      req.method() === "POST"
    ) {
      if (catalogo.falharFoto) return json(route, 500, { message: "falhou" });
      catalogo.fotosEnviadas.push(url.pathname);
      return json(route, 200, { Key: url.pathname });
    }
    const tabela = /^\/rest\/v1\/(\w+)$/.exec(url.pathname);
    if (tabela?.[1] && req.method() === "GET") {
      const r = catalogo.tabela(tabela[1]);
      if (r) return json(route, r.status, r.corpo);
    }
    const funcao = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname);
    if (funcao?.[1]) {
      const r = catalogo.rpc(
        funcao[1],
        (req.postDataJSON() ?? {}) as Record<string, unknown>,
      );
      if (r) return json(route, r.status, r.corpo);
    }
    return json(route, 404, { message: "não simulado" });
  });
  return catalogo;
}

export async function entrar(
  pagina: Page,
  senha = "tres palavras faceis",
): Promise<void> {
  await pagina.goto("/");
  await pagina.getByLabel("Usuário").fill("dona@teste.com");
  await pagina.getByLabel("Senha", { exact: true }).fill(senha);
  await pagina.getByRole("button", { name: "Entrar no sistema" }).click();
  // Espera a sessão existir antes de o teste navegar por endereço (evita voltar ao login).
  if (senha !== "errada") {
    await pagina
      .getByRole("navigation", { name: "Principal" })
      .or(
        pagina.getByRole("heading", {
          name: "Seu acesso ainda não está liberado",
        }),
      )
      .locator("visible=true")
      .first()
      .waitFor();
  }
}

/** RNF-06: nenhuma rolagem horizontal da página. */
export async function semRolagemHorizontal(pagina: Page): Promise<boolean> {
  return pagina.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
}

/** Abre uma seção pelo menu; no celular, as que não cabem na barra ficam em "Mais" (6.3). */
export async function irPara(pagina: Page, nome: string): Promise<void> {
  const visivel = () =>
    pagina
      .getByRole("link", { name: nome, exact: true })
      .locator("visible=true")
      .first();
  await pagina
    .getByRole("navigation", { name: "Principal" })
    .locator("visible=true")
    .first()
    .waitFor();
  if ((await visivel().count()) === 0)
    await pagina
      .getByRole("link", { name: "Mais" })
      .locator("visible=true")
      .first()
      .click();
  await visivel().click();
}
