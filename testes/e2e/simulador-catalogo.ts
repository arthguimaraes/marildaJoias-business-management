/**
 * Catálogo e clientes simulados em memória para os testes de tela. As regras de verdade (estoque pela
 * soma dos movimentos, chave única, arquivar e excluir) são testadas no banco (testes/banco); aqui só
 * o suficiente para as telas se comportarem como no sistema.
 */
interface Produto {
  id: string;
  nome: string;
  codigo: string;
  categoria_id: string;
  preco_venda: number;
  preco_custo: number | null;
  quantidade: number;
  estoque_minimo: number | null;
  tamanho: string | null;
  material: string | null;
  descricao: string | null;
  observacoes: string | null;
  fornecedor_id: string | null;
  imagem_path: string | null;
  miniatura_path: string | null;
  ativo: boolean;
  criado_em: string;
  historico: {
    id: string;
    tipo: string;
    quantidade: number;
    motivo: string | null;
    data: string;
    criado_em: string;
    ficaram: number;
    cliente: null;
  }[];
}
interface Cliente {
  id: string;
  nome: string;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  aniversario_dia: number | null;
  aniversario_mes: number | null;
  aniversario_ano: number | null;
  endereco: string | null;
  observacoes: string | null;
  aceita_mensagens: boolean;
  ativo: boolean;
  criado_em: string;
}

export interface Resposta {
  status: number;
  corpo: unknown;
}

type DecisaoImportacao =
  | "pendente"
  | "criar"
  | "atualizar"
  | "somar_estoque"
  | "ignorar";

interface LinhaImportacaoSim {
  numero: number;
  original: Record<string, string>;
  dados: Record<string, string | number | boolean | null>;
  problemas: { campo: string; mensagem: string }[];
  decisao: DecisaoImportacao;
  repetido: "certo" | "provavel" | "possivel" | null;
  repetido_linha: number | null;
  registro_existente_id: string | null;
  registro_criado_id: string | null;
  resultado: Record<string, unknown> | null;
}

interface ImportacaoSim {
  id: string;
  tipo: "produtos" | "clientes";
  nome_arquivo: string;
  status: "em_revisao" | "concluida" | "desfeita" | "descartada";
  criado_por: string;
  criado_em: string;
  concluida_em: string | null;
  desfeita_em: string | null;
  linhas: LinhaImportacaoSim[];
}

const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const camposProduto = (p: Produto) => ({
  nome: p.nome,
  categoria_id: p.categoria_id,
  preco_venda: p.preco_venda,
  preco_custo: p.preco_custo,
  estoque_minimo: p.estoque_minimo,
  codigo: p.codigo,
  tamanho: p.tamanho,
  material: p.material,
  descricao: p.descricao,
  observacoes: p.observacoes,
});
const camposCliente = (c: Cliente) => ({
  nome: c.nome,
  telefone: c.telefone,
  whatsapp: c.whatsapp,
  email: c.email,
  aniversario_dia: c.aniversario_dia,
  aniversario_mes: c.aniversario_mes,
  aniversario_ano: c.aniversario_ano,
  endereco: c.endereco,
  observacoes: c.observacoes,
});
const casa = (alvo: string, texto: string | null) =>
  !texto ||
  normalizar(texto)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => normalizar(alvo).includes(w));
const erro = (codigo: string, detalhe?: unknown): Resposta => ({
  status: 400,
  corpo: {
    code: "P0001",
    message: codigo,
    details: detalhe === undefined ? null : JSON.stringify(detalhe),
  },
});
const ok = (corpo: unknown): Resposta => ({ status: 200, corpo });

export class CatalogoSimulado {
  categorias = [
    {
      id: "c-joias",
      nome: "Joias",
      categoria_pai_id: null as string | null,
      ordem: 1,
      ativa: true,
    },
    {
      id: "c-oculos",
      nome: "Óculos de sol",
      categoria_pai_id: null as string | null,
      ordem: 2,
      ativa: true,
    },
    {
      id: "c-outros",
      nome: "Outros",
      categoria_pai_id: null as string | null,
      ordem: 3,
      ativa: true,
    },
    {
      id: "c-aneis",
      nome: "Anéis",
      categoria_pai_id: "c-joias" as string | null,
      ordem: 1,
      ativa: true,
    },
    {
      id: "c-brincos",
      nome: "Brincos",
      categoria_pai_id: "c-joias" as string | null,
      ordem: 2,
      ativa: true,
    },
  ];
  fornecedores: {
    id: string;
    nome: string;
    telefone: string | null;
    observacoes: string | null;
    ativo: boolean;
  }[] = [];
  produtos: Produto[] = [];
  clientes: Cliente[] = [];
  /** Quantidade que muda "por fora", para simular outra tela vendendo (CA-06). */
  vendaPorFora: { produto: string; quantidade: number } | null = null;
  /** Falhar o envio de foto, para testar "Tentar de novo". */
  falharFoto = false;
  fotosEnviadas: string[] = [];
  formas = [
    {
      id: "f-dinheiro",
      nome: "Dinheiro",
      tipo: "dinheiro",
      taxa_pontos_base: 0,
      ordem: 1,
      ativa: true,
    },
    {
      id: "f-pix",
      nome: "Pix",
      tipo: "pix",
      taxa_pontos_base: 0,
      ordem: 2,
      ativa: true,
    },
    {
      id: "f-credito",
      nome: "Cartão de crédito",
      tipo: "credito",
      taxa_pontos_base: 0,
      ordem: 3,
      ativa: true,
    },
    {
      id: "f-debito",
      nome: "Cartão de débito",
      tipo: "debito",
      taxa_pontos_base: 0,
      ordem: 4,
      ativa: true,
    },
    {
      id: "f-credito-cliente",
      nome: "Crédito da cliente",
      tipo: "credito_cliente",
      taxa_pontos_base: 0,
      ordem: 5,
      ativa: true,
    },
  ];
  configuracoes = {
    nome_negocio: "Marilda Joias",
    telefone_suporte: "48999330538",
    desconto_alerta_percentual: 10,
    mensagem_cobranca: "Oi, {nome}!",
    mensagem_comprovante: "Oi, {nome}! Segue o comprovante da sua compra.",
  };
  /** Crédito por cliente (id → centavos). */
  creditos = new Map<string, number>();
  vendas: Record<string, unknown>[] = [];
  importacoes: ImportacaoSim[] = [];
  private numeroVenda = 1;
  private seq = 1001;
  private seqImportacao = 0;
  private chaves = new Map<string, unknown>();

  private idem(chave: string | undefined, f: () => Resposta): Resposta {
    if (chave && this.chaves.has(chave)) return ok(this.chaves.get(chave));
    const r = f();
    if (chave && r.status === 200) this.chaves.set(chave, r.corpo);
    return r;
  }

  cliente(nome: string, telefone: string | null = "48999990000"): Cliente {
    const c: Cliente = {
      id: `c${String(this.clientes.length + 1)}`,
      nome,
      telefone,
      whatsapp: telefone,
      email: null,
      aniversario_dia: null,
      aniversario_mes: null,
      aniversario_ano: null,
      endereco: null,
      observacoes: null,
      aceita_mensagens: true,
      ativo: true,
      criado_em: "2026-12-01T12:00:00Z",
    };
    this.clientes.push(c);
    return c;
  }

  /** Dívida antiga já anotada, com parcelas nos vencimentos dados. */
  divida(
    cliente: Cliente,
    parcelas: { vencimento: string; valor: number }[],
  ): void {
    const total = parcelas.reduce((t, p) => t + p.valor, 0);
    const id = `v${String(this.numeroVenda)}`;
    this.vendas.unshift({
      id,
      numero: this.numeroVenda++,
      tipo: "saldo_anterior",
      cliente_id: cliente.id,
      cliente: cliente.nome,
      data_venda: "2026-11-01",
      criado_em: "2026-11-01T12:00:00Z",
      status: "concluida",
      total,
      pago: 0,
      saldo: total,
      itens: [],
      recebimentos: [],
      observacoes: null,
      parcelas: parcelas.map((p, n) => ({
        numero: n + 1,
        vencimento: p.vencimento,
        valor: p.valor,
        pendente: p.valor,
      })),
    });
  }

  produto(nome: string, dados: Partial<Produto> = {}): Produto {
    const id = `p${String(this.seq)}`;
    const p: Produto = {
      id,
      nome,
      codigo: String(this.seq++),
      categoria_id: "c-aneis",
      preco_venda: 8990,
      preco_custo: null,
      quantidade: 0,
      estoque_minimo: null,
      tamanho: null,
      material: null,
      descricao: null,
      observacoes: null,
      fornecedor_id: null,
      imagem_path: null,
      miniatura_path: null,
      ativo: true,
      criado_em: "2026-12-17T12:00:00Z",
      historico: [],
      ...dados,
    };
    if (p.quantidade > 0)
      this.mover(p, "estoque_inicial", p.quantidade, null, false);
    this.produtos.push(p);
    return p;
  }

  private mover(
    p: Produto,
    tipo: string,
    q: number,
    motivo: string | null,
    somar = true,
  ) {
    if (somar) p.quantidade += q;
    p.historico.unshift({
      id: crypto.randomUUID(),
      tipo,
      quantidade: q,
      motivo,
      data: "2026-12-17",
      criado_em: new Date().toISOString(),
      ficaram: p.quantidade,
      cliente: null,
    });
  }

  private semUso(p: Produto) {
    return p.historico.every((m) => m.tipo === "estoque_inicial");
  }

  tabela(nome: string): Resposta | null {
    if (nome === "categorias") return ok(this.categorias);
    if (nome === "formas_pagamento") return ok(this.formas);
    if (nome === "configuracoes") return ok(this.configuracoes);
    if (nome === "fornecedores")
      return ok(
        [...this.fornecedores].sort((a, b) => a.nome.localeCompare(b.nome)),
      );
    return null;
  }

  rpc(nome: string, a: Record<string, unknown>): Resposta | null {
    const chave = a.p_chave as string | undefined;
    const s = (k: string) => (a[k] ?? null) as string | null;
    switch (nome) {
      case "buscar_produtos": {
        const situacao = s("p_situacao") ?? "ativos";
        const cat = s("p_categoria");
        const lista = this.produtos
          .filter((p) =>
            casa(
              `${p.nome} ${p.codigo} ${p.tamanho ?? ""} ${p.material ?? ""}`,
              s("p_texto"),
            ),
          )
          .filter(
            (p) =>
              !cat ||
              p.categoria_id === cat ||
              this.categorias.find((c) => c.id === p.categoria_id)
                ?.categoria_pai_id === cat,
          )
          .filter((p) =>
            situacao === "arquivados"
              ? !p.ativo
              : situacao === "acabando"
                ? p.ativo &&
                  p.estoque_minimo !== null &&
                  p.quantidade > 0 &&
                  p.quantidade <= p.estoque_minimo
                : situacao === "acabou"
                  ? p.ativo && p.quantidade === 0
                  : p.ativo,
          )
          .sort(
            (x, y) => x.nome.localeCompare(y.nome) || x.id.localeCompare(y.id),
          )
          .filter(
            (p) =>
              !s("p_cursor_nome") ||
              p.nome.localeCompare(s("p_cursor_nome") ?? "") > 0 ||
              (p.nome === s("p_cursor_nome") &&
                p.id > (s("p_cursor_id") ?? "")),
          )
          .slice(0, (a.p_limite as number | undefined) ?? 30);
        return ok(
          lista.map((p) => ({
            ...p,
            categoria:
              this.categorias.find((c) => c.id === p.categoria_id)?.nome ?? "",
          })),
        );
      }
      case "sugestoes_produto": {
        const campo = s("p_campo") as "nome" | "tamanho" | "material";
        return ok(
          [
            ...new Set(
              this.produtos
                .map((p) => p[campo])
                .filter(
                  (v): v is string => Boolean(v) && casa(v ?? "", s("p_texto")),
                ),
            ),
          ].slice(0, 8),
        );
      }
      case "detalhe_produto": {
        const p = this.produtos.find((x) => x.id === s("p_id"));
        if (!p) return erro("NAO_ENCONTRADO");
        const c = this.categorias.find((x) => x.id === p.categoria_id);
        return ok({
          ...p,
          categoria: c?.nome ?? "",
          categoria_pai_id: c?.categoria_pai_id ?? null,
          fornecedor:
            this.fornecedores.find((f) => f.id === p.fornecedor_id)?.nome ??
            null,
          pode_excluir: this.semUso(p),
        });
      }
      case "salvar_produto":
        return this.idem(chave, () => {
          const d = a.p_dados as Partial<Produto> & { categoria_id: string };
          if (!d.nome || d.nome.trim().length < 2) return erro("NOME_INVALIDO");
          if (!d.preco_venda) return erro("PRECO_INVALIDO");
          if (
            d.codigo &&
            this.produtos.some(
              (p) =>
                p.id !== s("p_id") &&
                normalizar(p.codigo) === normalizar(d.codigo ?? ""),
            )
          )
            return erro("CODIGO_REPETIDO");
          const id = s("p_id");
          if (id) {
            const p = this.produtos.find((x) => x.id === id);
            if (!p) return erro("NAO_ENCONTRADO");
            Object.assign(p, {
              ...d,
              codigo: d.codigo ?? p.codigo,
              quantidade: p.quantidade,
            });
            return ok({ id: p.id, codigo: p.codigo });
          }
          const { codigo, ...resto } = d;
          const p = this.produto(d.nome, {
            ...resto,
            ...(codigo ? { codigo } : {}),
            quantidade: (a.p_quantidade_inicial as number | undefined) ?? 0,
          });
          return ok({ id: p.id, codigo: p.codigo });
        });
      case "ajustar_estoque":
        return this.idem(chave, () => {
          const p = this.produtos.find((x) => x.id === s("p_produto"));
          if (!p) return erro("NAO_ENCONTRADO");
          if (this.vendaPorFora?.produto === p.id) {
            this.mover(p, "venda", -this.vendaPorFora.quantidade, null);
            this.vendaPorFora = null;
          }
          if (a.p_quantidade_vista !== p.quantidade)
            return erro("ESTOQUE_MUDOU");
          const q = a.p_quantidade as number;
          const tipo = s("p_tipo");
          const dif =
            tipo === "entrada" ? q : tipo === "perda" ? -q : q - p.quantidade;
          if (tipo === "perda" && !s("p_motivo"))
            return erro("MOTIVO_OBRIGATORIO");
          if (Math.abs(dif) >= 10 && !a.p_confirmado)
            return erro("CONFIRMACAO_NECESSARIA");
          const de = p.quantidade;
          this.mover(
            p,
            tipo === "contagem" ? "ajuste" : (tipo ?? ""),
            dif,
            s("p_motivo"),
          );
          return ok({ de, para: p.quantidade });
        });
      case "arquivar_produto":
        return this.idem(chave, () => {
          const p = this.produtos.find((x) => x.id === s("p_id"));
          if (!p) return erro("NAO_ENCONTRADO");
          p.ativo = !(a.p_arquivar ?? true);
          return ok({ id: p.id, ativo: p.ativo });
        });
      case "excluir_produto":
        return this.idem(chave, () => {
          const p = this.produtos.find((x) => x.id === s("p_id"));
          if (!p) return erro("NAO_ENCONTRADO");
          if (!this.semUso(p)) return erro("PRODUTO_COM_HISTORICO");
          this.produtos = this.produtos.filter((x) => x !== p);
          return ok({ id: p.id, excluido: true });
        });
      case "definir_imagem_produto": {
        const p = this.produtos.find((x) => x.id === s("p_id"));
        if (!p) return erro("NAO_ENCONTRADO");
        p.imagem_path = s("p_imagem");
        p.miniatura_path = s("p_miniatura");
        return ok({ id: p.id });
      }
      case "salvar_fornecedor":
        return this.idem(chave, () => {
          const d = a.p_dados as {
            nome: string;
            telefone?: string;
            observacoes?: string;
            ativo?: boolean;
          };
          if (
            this.fornecedores.some(
              (f) =>
                f.id !== s("p_id") && normalizar(f.nome) === normalizar(d.nome),
            )
          )
            return erro("FORNECEDOR_REPETIDO");
          const existente = this.fornecedores.find((f) => f.id === s("p_id"));
          if (existente) {
            Object.assign(existente, {
              nome: d.nome,
              telefone: d.telefone || null,
              observacoes: d.observacoes || null,
              ativo: d.ativo ?? true,
            });
            return ok({ id: existente.id });
          }
          const id = `f${String(this.fornecedores.length + 1)}`;
          this.fornecedores.push({
            id,
            nome: d.nome,
            telefone: d.telefone || null,
            observacoes: d.observacoes || null,
            ativo: true,
          });
          return ok({ id });
        });
      case "salvar_categoria":
        return this.idem(chave, () => {
          const d = a.p_dados as {
            nome: string;
            categoria_pai_id: string | null;
            ativa?: boolean;
          };
          if (
            this.categorias.some(
              (c) =>
                c.id !== s("p_id") &&
                c.categoria_pai_id === d.categoria_pai_id &&
                normalizar(c.nome) === normalizar(d.nome),
            )
          )
            return erro("CATEGORIA_REPETIDA");
          const existente = this.categorias.find((c) => c.id === s("p_id"));
          if (existente) {
            Object.assign(existente, {
              nome: d.nome,
              categoria_pai_id: d.categoria_pai_id,
              ativa: d.ativa ?? true,
            });
            return ok({ id: existente.id });
          }
          const id = `c${String(this.categorias.length + 1)}`;
          this.categorias.push({
            id,
            nome: d.nome,
            categoria_pai_id: d.categoria_pai_id,
            ordem: 99,
            ativa: true,
          });
          return ok({ id });
        });
      case "buscar_clientes": {
        const texto = (s("p_texto") ?? "").replace(/[()\-.]/g, "");
        const lista = this.clientes
          .filter(
            (c) =>
              c.ativo === !a.p_arquivados &&
              casa(
                `${c.nome} ${c.telefone ?? ""} ${c.whatsapp ?? ""}`,
                texto || null,
              ),
          )
          .filter(() => !a.p_com_saldo)
          .sort((x, y) => x.nome.localeCompare(y.nome));
        return ok(
          lista.map((c) => ({
            id: c.id,
            nome: c.nome,
            telefone: c.telefone,
            whatsapp: c.whatsapp,
            saldo: 0,
            ativo: c.ativo,
          })),
        );
      }
      case "parecidos_cliente": {
        const tel = s("p_telefone");
        const nomeN = normalizar(s("p_nome") ?? "");
        return ok(
          this.clientes
            .filter(
              (c) =>
                c.id !== s("p_ignorar") &&
                ((tel && (c.telefone === tel || c.whatsapp === tel)) ||
                  normalizar(c.nome) === nomeN),
            )
            .map((c) => ({
              id: c.id,
              nome: c.nome,
              telefone: c.telefone,
              motivo:
                tel && (c.telefone === tel || c.whatsapp === tel)
                  ? "telefone"
                  : "nome",
            })),
        );
      }
      case "salvar_cliente":
        return this.idem(chave, () => {
          const d = a.p_dados as Omit<Cliente, "id" | "ativo" | "criado_em">;
          if (!d.nome || d.nome.trim().length < 2) return erro("NOME_INVALIDO");
          const existente = this.clientes.find((c) => c.id === s("p_id"));
          if (existente) {
            Object.assign(existente, d);
            return ok({ id: existente.id });
          }
          const id = `cl${String(this.clientes.length + 1)}`;
          this.clientes.push({
            ...d,
            id,
            ativo: true,
            criado_em: "2026-12-17T12:00:00Z",
          });
          return ok({ id });
        });
      case "ficha_cliente": {
        const c = this.clientes.find((x) => x.id === s("p_id"));
        if (!c) return erro("NAO_ENCONTRADO");
        const minhas = this.vendas.filter(
          (v) => v.cliente_id === c.id && v.status !== "cancelada",
        );
        const parcelas = this.parcelasDe(c.id);
        const hoje = new Date().toISOString().slice(0, 10);
        return ok({
          ...c,
          saldo: parcelas.reduce((t, p) => t + p.pendente, 0),
          credito: this.creditos.get(c.id) ?? 0,
          atrasado: parcelas
            .filter((p) => p.vencimento < hoje)
            .reduce((t, p) => t + p.pendente, 0),
          parcelas: parcelas.map((p) => ({ ...p, valor: p.pendente })),
          compras: minhas.map((v) => ({
            id: v.id,
            numero: v.numero,
            tipo: v.tipo,
            data_venda: v.data_venda,
            total: v.total,
            saldo: v.saldo,
            status: v.status,
            corrigida: false,
            pecas: (v.itens as unknown[]).length,
          })),
          resumo: {
            total_comprado: minhas
              .filter((v) => v.tipo === "venda")
              .reduce((t, v) => t + (v.total as number), 0),
            quantidade: minhas.filter((v) => v.tipo === "venda").length,
            ultima_compra:
              (minhas.find((v) => v.tipo === "venda")?.data_venda as
                | string
                | undefined) ?? null,
          },
        });
      }
      case "painel_inicial": {
        const vendas = this.vendas.filter(
          (v) => v.tipo === "venda" && v.status !== "cancelada",
        );
        const soma = (l: Record<string, unknown>[], k: string) =>
          l.reduce((t, v) => t + (v[k] as number), 0);
        const hoje = vendas.filter((v) => v.data_venda === "2026-12-17");
        const mes = vendas.filter((v) =>
          String(v.data_venda).startsWith("2026-12"),
        );
        const parcelas = this.clientes.flatMap((c) =>
          this.parcelasDe(c.id).map((p) => ({
            ...p,
            cliente_id: c.id,
            cliente: c.nome,
          })),
        );
        return ok({
          hoje: "2026-12-17",
          vendido_hoje: { valor: soma(hoje, "total"), quantidade: hoje.length },
          vendido_mes: {
            valor: soma(mes, "total"),
            quantidade: mes.length,
            recebido: soma(mes, "pago"),
          },
          a_receber: {
            total: parcelas.reduce((t, p) => t + p.pendente, 0),
            atrasado: parcelas
              .filter((p) => p.vencimento < "2026-12-17")
              .reduce((t, p) => t + p.pendente, 0),
          },
          totais: {
            clientes: this.clientes.length,
            produtos: this.produtos.length,
          },
          receber_agora: parcelas
            .filter((p) => p.pendente > 0 && p.vencimento <= "2026-12-24")
            .slice(0, 5)
            .map((p) => ({
              venda_id: p.venda_id,
              cliente_id: p.cliente_id,
              cliente: p.cliente,
              vencimento: p.vencimento,
              valor: p.pendente,
              numero: p.numero,
            })),
          ultimas_vendas: vendas
            .slice(0, 5)
            .map((v) => ({
              id: v.id,
              numero: v.numero,
              data_venda: v.data_venda,
              cliente: v.cliente ?? null,
              total: v.total,
              saldo: v.saldo,
              status: v.status,
            })),
          avisos: {
            acabando: this.produtos.filter(
              (p) =>
                p.quantidade > 0 &&
                p.estoque_minimo !== null &&
                p.quantidade <= p.estoque_minimo,
            ).length,
            acabou: this.produtos.filter((p) => p.quantidade === 0).length,
          },
          mais_vendidos: [],
          tem_vendas: vendas.length > 0,
        });
      }
      case "a_receber": {
        return ok(
          this.clientes.flatMap((c) =>
            this.parcelasDe(c.id).map((p) => ({
              ...p,
              cliente_id: c.id,
              cliente: c.nome,
              telefone: c.whatsapp ?? c.telefone,
            })),
          ),
        );
      }
      case "registrar_recebimento":
        return this.idem(chave, () => {
          const valor = a.p_valor as number;
          const abertas = this.parcelasDe(s("p_cliente") ?? "").filter(
            (p) => !s("p_venda") || p.venda_id === s("p_venda"),
          );
          const saldo = abertas.reduce((t, p) => t + p.pendente, 0);
          if (valor <= 0) return erro("VALOR_INVALIDO");
          if (valor > saldo) return erro("VALOR_ACIMA_DO_SALDO", { saldo });
          const distribuicao: {
            venda_id: string;
            numero: number;
            valor: number;
          }[] = [];
          let resta = valor;
          for (const p of abertas.sort((x, y) =>
            x.vencimento.localeCompare(y.vencimento),
          )) {
            if (resta <= 0) break;
            const parte = Math.min(resta, p.pendente);
            const v = this.vendas.find((x) => x.id === p.venda_id)!;
            const parc = (
              v.parcelas as { numero: number; pendente: number }[]
            ).find((x) => x.numero === p.numero_parcela)!;
            parc.pendente -= parte;
            Object.assign(v, {
              pago: (v.pago as number) + parte,
              saldo: (v.saldo as number) - parte,
            });
            (v.recebimentos as unknown[]).push({
              id: `${String(v.id)}-r${String((v.recebimentos as unknown[]).length)}`,
              natureza: "recebimento",
              valor: parte,
              data: s("p_data"),
              forma: this.formas.find((f) => f.id === s("p_forma"))?.nome ?? "",
              anulado_em: null,
              motivo_anulacao: null,
            });
            const d = distribuicao.find((x) => x.venda_id === v.id);
            if (d) d.valor += parte;
            else
              distribuicao.push({
                venda_id: v.id as string,
                numero: v.numero as number,
                valor: parte,
              });
            resta -= parte;
          }
          return ok({
            grupo_id: crypto.randomUUID(),
            distribuicao,
            saldo_restante: saldo - valor,
          });
        });
      case "registrar_saldo_anterior":
        return this.idem(chave, () => {
          const c = this.clientes.find((x) => x.id === s("p_cliente"));
          if (!c) return erro("NAO_ENCONTRADO");
          const total = a.p_valor as number;
          const ps = a.p_parcelas as { vencimento: string; valor: number }[];
          if (ps.reduce((t, p) => t + p.valor, 0) !== total)
            return erro("SOMA_DIFERENTE");
          const id = `v${String(this.numeroVenda)}`;
          const numero = this.numeroVenda++;
          this.vendas.unshift({
            id,
            numero,
            tipo: "saldo_anterior",
            cliente_id: c.id,
            cliente: c.nome,
            data_venda: s("p_data"),
            criado_em: new Date().toISOString(),
            status: "concluida",
            total,
            pago: 0,
            saldo: total,
            itens: [],
            recebimentos: [],
            observacoes: s("p_observacoes"),
            parcelas: ps.map((p, n) => ({
              numero: n + 1,
              vencimento: p.vencimento,
              valor: p.valor,
              pendente: p.valor,
            })),
          });
          return ok({ id, numero });
        });
      case "arquivar_cliente":
        return this.idem(chave, () => {
          const c = this.clientes.find((x) => x.id === s("p_id"));
          if (!c) return erro("NAO_ENCONTRADO");
          c.ativo = !(a.p_arquivar ?? true);
          return ok({ id: c.id, ativo: c.ativo });
        });
      case "juntar_clientes":
        return this.idem(chave, () => {
          const m = this.clientes.find((x) => x.id === s("p_manter"));
          const r = this.clientes.find((x) => x.id === s("p_remover"));
          if (!m || !r) return erro("CLIENTE_NAO_ENCONTRADO");
          if (m === r) return erro("CLIENTES_IGUAIS");
          let movidas = 0;
          for (const v of this.vendas)
            if (v.cliente_id === r.id) {
              v.cliente_id = m.id;
              movidas++;
            }
          r.ativo = false;
          return ok({
            id: m.id,
            arquivado: r.id,
            vendas_movidas: movidas,
            creditos_movidos: 0,
          });
        });
      case "anonimizar_cliente":
        return this.idem(chave, () => {
          const c = this.clientes.find((x) => x.id === s("p_cliente"));
          if (!c) return erro("CLIENTE_NAO_ENCONTRADO");
          if (this.parcelasDe(c.id).some((p) => p.pendente > 0))
            return erro("SALDO_EM_ABERTO");
          const numero = this.clientes.indexOf(c) + 1;
          Object.assign(c, {
            nome: `Cliente removida nº ${String(numero)}`,
            telefone: null,
            whatsapp: null,
            email: null,
            ativo: false,
          });
          return ok({ id: c.id, numero });
        });
      case "diagnostico_fotos":
        return ok({ arquivos: 3, bytes: 2_500_000 });
      case "registrar_venda":
        return this.idem(chave, () =>
          this.registrarVenda(a.p_venda as VendaPedido),
        );
      case "detalhe_venda": {
        const v = this.vendas.find((x) => x.id === s("p_id"));
        return v ? ok(v) : erro("NAO_ENCONTRADO");
      }
      case "desfazer_venda":
        return this.idem(chave, () => {
          const i = this.vendas.findIndex((x) => x.id === s("p_venda"));
          const v = this.vendas[i];
          if (!v) return erro("NAO_ENCONTRADO");
          for (const it of v.itens as {
            produto_id: string | null;
            quantidade: number;
          }[]) {
            const p = this.produtos.find((x) => x.id === it.produto_id);
            if (p) this.mover(p, "venda_desfeita", it.quantidade, null);
          }
          this.vendas.splice(i, 1);
          return ok({ id: v.id });
        });
      case "listar_vendas": {
        const f = a.p_filtro as {
          texto: string | null;
          situacao: string;
          de: string | null;
          ate: string | null;
        };
        const t = (f.texto ?? "").toLowerCase();
        const lista = this.vendas
          .filter((v) => !v.corrigida_por || f.situacao === "canceladas")
          .filter((v) => {
            if (
              f.situacao === "canceladas"
                ? v.status !== "cancelada"
                : f.situacao === "falta_receber" &&
                  (v.status === "cancelada" || (v.saldo as number) <= 0)
            )
              return false;
            if (f.de && (v.data_venda as string) < f.de) return false;
            if (f.ate && (v.data_venda as string) > f.ate) return false;
            return (
              !t ||
              String(v.numero) === t ||
              ((v.cliente as string | null) ?? "").toLowerCase().includes(t)
            );
          });
        return ok(
          lista.map((v) => ({
            id: v.id,
            numero: v.numero,
            data_venda: v.data_venda,
            criado_em: v.criado_em,
            cliente_id: v.cliente_id,
            cliente: v.cliente,
            total: v.total,
            pago: v.pago,
            saldo: v.saldo,
            status: v.status,
            corrigida: Boolean(v.substitui),
            pecas: (v.itens as { descricao: string }[])
              .map((i) => i.descricao)
              .join(", "),
          })),
        );
      }
      case "cancelar_venda":
        return this.idem(chave, () => {
          const v = this.vendas.find((x) => x.id === s("p_venda"));
          if (!v) return erro("NAO_ENCONTRADO");
          if (v.status === "cancelada") return erro("VENDA_JA_CANCELADA");
          if (v.tem_devolucao) return erro("VENDA_COM_DEVOLUCAO");
          if (!s("p_motivo")) return erro("MOTIVO_OBRIGATORIO");
          if ((v.pago as number) > 0 && !a.p_destino)
            return erro("DESTINO_OBRIGATORIO");
          for (const it of v.itens as {
            produto_id: string | null;
            quantidade: number;
          }[]) {
            const p = this.produtos.find((x) => x.id === it.produto_id);
            if (p) this.mover(p, "cancelamento", it.quantidade, null);
          }
          Object.assign(v, {
            status: "cancelada",
            motivo_cancelamento: s("p_motivo"),
            saldo: 0,
            pode_desfazer: false,
          });
          return ok({ id: v.id });
        });
      case "editar_venda":
        return this.idem(chave, () => {
          const v = this.vendas.find((x) => x.id === s("p_venda"));
          if (!v) return erro("NAO_ENCONTRADO");
          const c = this.clientes.find((x) => x.id === a.p_cliente);
          if (!c && (v.saldo as number) > 0) return erro("CLIENTE_OBRIGATORIO");
          Object.assign(v, {
            observacoes: a.p_observacoes ?? null,
            cliente_id: c?.id ?? null,
            cliente: c?.nome ?? null,
          });
          return ok({ id: v.id });
        });
      case "alterar_vencimentos":
        return this.idem(chave, () => {
          const v = this.vendas.find((x) => x.id === s("p_venda"));
          if (!v) return erro("NAO_ENCONTRADO");
          const ps = a.p_parcelas as { vencimento: string; valor: number }[];
          if (ps.reduce((t, p) => t + p.valor, 0) !== v.saldo)
            return erro("SOMA_DIFERENTE");
          v.parcelas = ps.map((p, n) => ({
            numero: n + 1,
            vencimento: p.vencimento,
            valor: p.valor,
            pendente: p.valor,
          }));
          return ok({ id: v.id });
        });
      case "anular_recebimento":
        return this.idem(chave, () => {
          if (!s("p_motivo")) return erro("MOTIVO_OBRIGATORIO");
          for (const v of this.vendas) {
            const r = (
              v.recebimentos as {
                id: string;
                valor: number;
                anulado_em: string | null;
                motivo_anulacao: string | null;
              }[]
            ).find((x) => x.id === s("p_recebimento"));
            if (!r) continue;
            if (r.anulado_em) return erro("JA_ANULADO");
            Object.assign(r, {
              anulado_em: new Date().toISOString(),
              motivo_anulacao: s("p_motivo"),
            });
            Object.assign(v, {
              pago: (v.pago as number) - r.valor,
              saldo: (v.saldo as number) + r.valor,
            });
            return ok({ id: r.id });
          }
          return erro("NAO_ENCONTRADO");
        });
      case "importacao_em_revisao": {
        const imp = this.importacoes.find((i) => i.status === "em_revisao");
        if (!imp) return ok(null);
        return ok({
          id: imp.id,
          tipo: imp.tipo,
          nome_arquivo: imp.nome_arquivo,
          status: imp.status,
          criado_por: imp.criado_por,
          criado_em: imp.criado_em,
          concluida_em: imp.concluida_em,
          desfeita_em: imp.desfeita_em,
          linhas: imp.linhas.length,
          com_problema: imp.linhas.filter((l) => l.problemas.length > 0).length,
          pendentes: imp.linhas.filter((l) => l.decisao === "pendente").length,
        });
      }
      case "iniciar_importacao":
        return this.idem(chave, () => {
          const tipo = s("p_tipo");
          if (tipo !== "produtos" && tipo !== "clientes")
            return erro("TIPO_INVALIDO");
          if (this.importacoes.some((i) => i.status === "em_revisao"))
            return erro("IMPORTACAO_EM_ANDAMENTO");
          const imp: ImportacaoSim = {
            id: `imp${String(++this.seqImportacao)}`,
            tipo,
            nome_arquivo: s("p_nome_arquivo")?.trim() || "planilha",
            status: "em_revisao",
            criado_por: "u1",
            criado_em: new Date().toISOString(),
            concluida_em: null,
            desfeita_em: null,
            linhas: [],
          };
          this.importacoes.push(imp);
          return ok({ id: imp.id });
        });
      case "salvar_linhas_importacao":
        return this.idem(chave, () => {
          const imp = this.importacaoSim(s("p_importacao") ?? "");
          if (!imp) return erro("NAO_ENCONTRADO");
          if (imp.status !== "em_revisao") return erro("IMPORTACAO_FECHADA");
          const lista = a.p_linhas;
          if (!Array.isArray(lista) || lista.length === 0)
            return erro("LINHAS_INVALIDAS");
          if (lista.length > 200) return erro("BLOCO_GRANDE");
          for (const item of lista as Record<string, unknown>[]) {
            const numero = Number(item.numero);
            if (
              !Number.isInteger(numero) ||
              numero < 1 ||
              typeof item.dados !== "object" ||
              item.dados === null
            )
              return erro("LINHAS_INVALIDAS");
            const decisao = item.decisao;
            if (
              decisao !== undefined &&
              (typeof decisao !== "string" ||
                ![
                  "pendente",
                  "criar",
                  "atualizar",
                  "somar_estoque",
                  "ignorar",
                ].includes(decisao))
            )
              return erro("LINHAS_INVALIDAS");
            const dados = item.dados as LinhaImportacaoSim["dados"];
            const problemas = Array.isArray(item.problemas)
              ? (item.problemas as LinhaImportacaoSim["problemas"])
              : [];
            const atual = imp.linhas.find((l) => l.numero === numero);
            const novaDecisao: DecisaoImportacao =
              decisao === undefined
                ? (atual?.decisao ?? "pendente")
                : (decisao as DecisaoImportacao);
            if (atual) {
              atual.original = (item.original ?? {}) as Record<string, string>;
              atual.dados = dados;
              atual.problemas = problemas;
              atual.decisao = novaDecisao;
            } else {
              imp.linhas.push({
                numero,
                original: (item.original ?? {}) as Record<string, string>,
                dados,
                problemas,
                decisao: novaDecisao,
                repetido: null,
                repetido_linha: null,
                registro_existente_id: null,
                registro_criado_id: null,
                resultado: null,
              });
            }
          }
          if (imp.linhas.length > 2000) return erro("LIMITE_LINHAS");
          return ok({ total: imp.linhas.length });
        });
      case "analisar_repetidos":
        return this.idem(chave, () => {
          const imp = this.importacaoSim(s("p_importacao") ?? "");
          if (!imp) return erro("NAO_ENCONTRADO");
          if (imp.status !== "em_revisao") return erro("IMPORTACAO_FECHADA");
          return this.analisarRepetidosSimulado(imp);
        });
      case "decidir_linhas_importacao":
        return this.idem(chave, () => {
          const imp = this.importacaoSim(s("p_importacao") ?? "");
          if (!imp) return erro("NAO_ENCONTRADO");
          if (imp.status !== "em_revisao") return erro("IMPORTACAO_FECHADA");
          const decisao = a.p_decisao;
          if (
            typeof decisao !== "string" ||
            !["criar", "atualizar", "somar_estoque", "ignorar"].includes(
              decisao,
            ) ||
            (imp.tipo === "clientes" && decisao === "somar_estoque")
          )
            return erro("DECISAO_INVALIDA");
          const numeros = (a.p_numeros as number[] | undefined) ?? [];
          const alvos = imp.linhas.filter((l) => numeros.includes(l.numero));
          if (
            (decisao === "atualizar" || decisao === "somar_estoque") &&
            alvos.some((l) => l.registro_existente_id === null)
          ) {
            return erro("DECISAO_INVALIDA");
          }
          for (const l of alvos) l.decisao = decisao as DecisaoImportacao;
          return ok({ alteradas: alvos.length });
        });
      case "concluir_importacao":
        return this.idem(chave, () =>
          this.concluirImportacaoSimulada(s("p_importacao") ?? ""),
        );
      case "desfazer_importacao":
        return this.idem(chave, () =>
          this.desfazerImportacaoSimulada(s("p_importacao") ?? ""),
        );
      case "descartar_importacao":
        return this.idem(chave, () => {
          const imp = this.importacaoSim(s("p_importacao") ?? "");
          if (!imp) return erro("NAO_ENCONTRADO");
          if (imp.status !== "em_revisao") return erro("IMPORTACAO_FECHADA");
          imp.status = "descartada";
          imp.linhas = [];
          return ok({ id: imp.id });
        });
      case "linhas_importacao":
        return this.linhasImportacaoSimulada(s("p_importacao") ?? "");
      default:
        return null;
    }
  }

  private importacaoSim(id: string): ImportacaoSim | undefined {
    return this.importacoes.find((i) => i.id === id);
  }

  private categoriaSim(nome: string): string {
    const achada = this.categorias.find(
      (c) => normalizar(c.nome) === normalizar(nome),
    );
    if (achada) return achada.id;
    const id = `cimp${String(this.categorias.length + 1)}`;
    this.categorias.push({
      id,
      nome,
      categoria_pai_id: null,
      ordem: 99,
      ativa: true,
    });
    return id;
  }

  private existenteDe(
    imp: ImportacaoSim,
    linha: LinhaImportacaoSim,
  ): Record<string, unknown> | null {
    if (!linha.registro_existente_id) return null;
    if (imp.tipo === "produtos") {
      const p = this.produtos.find((x) => x.id === linha.registro_existente_id);
      if (!p) return null;
      return {
        id: p.id,
        nome: p.nome,
        codigo: p.codigo,
        categoria:
          this.categorias.find((c) => c.id === p.categoria_id)?.nome ?? "",
        preco_venda: p.preco_venda,
        quantidade: p.quantidade,
        tamanho: p.tamanho,
      };
    }
    const c = this.clientes.find((x) => x.id === linha.registro_existente_id);
    return c
      ? {
          id: c.id,
          nome: c.nome,
          telefone: c.telefone,
          whatsapp: c.whatsapp,
          email: c.email,
        }
      : null;
  }

  private linhasImportacaoSimulada(id: string): Resposta {
    const imp = this.importacaoSim(id);
    if (!imp) return erro("NAO_ENCONTRADO");
    return ok(
      [...imp.linhas]
        .sort((a, b) => a.numero - b.numero)
        .map((l) => ({
          numero: l.numero,
          original: l.original,
          dados: l.dados,
          problemas: l.problemas,
          decisao: l.decisao,
          repetido: l.repetido,
          repetido_linha: l.repetido_linha,
          existente: this.existenteDe(imp, l),
        })),
    );
  }

  private analisarRepetidosSimulado(imp: ImportacaoSim): Resposta {
    const linhas = [...imp.linhas].sort((a, b) => a.numero - b.numero);
    for (const l of linhas) {
      let existenteId: string | null = null;
      let grau: LinhaImportacaoSim["repetido"] = null;
      let repetidoLinha: number | null = null;
      const d = l.dados;
      if (imp.tipo === "produtos") {
        const codigo = typeof d.codigo === "string" ? d.codigo.trim() : "";
        if (codigo) {
          const p = this.produtos.find(
            (x) => normalizar(x.codigo) === normalizar(codigo),
          );
          if (p) {
            existenteId = p.id;
            grau = "certo";
          }
          const anterior = linhas.find(
            (o) =>
              o.numero < l.numero &&
              typeof o.dados.codigo === "string" &&
              o.dados.codigo.trim() !== "" &&
              normalizar(o.dados.codigo) === normalizar(codigo),
          );
          if (anterior) {
            repetidoLinha = anterior.numero;
            grau ??= "certo";
          }
        }
        if (!grau) {
          const nome = typeof d.nome === "string" ? d.nome : "";
          const categoria = typeof d.categoria === "string" ? d.categoria : "";
          const tamanho = typeof d.tamanho === "string" ? d.tamanho : "";
          const categoriaDe = (p: Produto) =>
            this.categorias.find((c) => c.id === p.categoria_id)?.nome ?? "";
          const p = this.produtos.find(
            (x) =>
              normalizar(x.nome) === normalizar(nome) &&
              normalizar(categoriaDe(x)) === normalizar(categoria) &&
              normalizar(x.tamanho ?? "") === normalizar(tamanho),
          );
          if (p) {
            existenteId = p.id;
            grau = "provavel";
          }
          const anterior = linhas.find(
            (o) =>
              o.numero < l.numero &&
              typeof o.dados.nome === "string" &&
              normalizar(o.dados.nome) === normalizar(nome) &&
              normalizar(String(o.dados.categoria ?? "")) ===
                normalizar(categoria) &&
              normalizar(String(o.dados.tamanho ?? "")) === normalizar(tamanho),
          );
          if (anterior) {
            repetidoLinha = anterior.numero;
            grau ??= "provavel";
          }
        }
      } else {
        const tels = [d.telefone, d.whatsapp].filter(
          (t): t is string => typeof t === "string" && t !== "",
        );
        if (tels.length > 0) {
          const nome = typeof d.nome === "string" ? d.nome : "";
          const c = this.clientes.find(
            (x) =>
              (x.telefone !== null && tels.includes(x.telefone)) ||
              (x.whatsapp !== null && tels.includes(x.whatsapp)),
          );
          if (c) {
            existenteId = c.id;
            grau =
              normalizar(c.nome) === normalizar(nome) ? "certo" : "provavel";
          }
          const anterior = linhas.find(
            (o) =>
              o.numero < l.numero &&
              [o.dados.telefone, o.dados.whatsapp].some(
                (t) => typeof t === "string" && tels.includes(t),
              ),
          );
          if (anterior) {
            repetidoLinha = anterior.numero;
            grau ??= "provavel";
          }
        }
        if (!grau) {
          const nome = typeof d.nome === "string" ? d.nome : "";
          const c = this.clientes.find(
            (x) => normalizar(x.nome) === normalizar(nome),
          );
          if (c) {
            existenteId = c.id;
            grau = "possivel";
          }
        }
      }
      l.repetido = grau;
      l.repetido_linha = repetidoLinha;
      l.registro_existente_id = existenteId;
      if (l.decisao === "pendente")
        l.decisao =
          grau === "certo" || grau === "provavel" ? "pendente" : "criar";
    }
    return ok({
      certos: imp.linhas.filter((l) => l.repetido === "certo").length,
      provaveis: imp.linhas.filter((l) => l.repetido === "provavel").length,
      possiveis: imp.linhas.filter((l) => l.repetido === "possivel").length,
    });
  }

  private concluirImportacaoSimulada(id: string): Resposta {
    const imp = this.importacaoSim(id);
    if (!imp) return erro("NAO_ENCONTRADO");
    if (imp.status !== "em_revisao") return erro("IMPORTACAO_FECHADA");
    const linhas = [...imp.linhas].sort((a, b) => a.numero - b.numero);
    if (!linhas.some((l) => l.decisao !== "ignorar"))
      return erro("NADA_PARA_IMPORTAR");
    if (linhas.some((l) => l.decisao !== "ignorar" && l.problemas.length > 0))
      return erro("LINHAS_COM_PROBLEMA");
    if (linhas.some((l) => l.decisao === "pendente"))
      return erro("DECISAO_PENDENTE");
    let criados = 0;
    let atualizados = 0;
    let somados = 0;
    let ignorados = 0;
    for (const l of linhas) {
      const d = l.dados;
      if (l.decisao === "ignorar") {
        ignorados++;
        continue;
      }
      if (imp.tipo === "produtos") {
        if (l.decisao === "criar") {
          const quantidade = Number(d.quantidade ?? 0);
          if (!Number.isInteger(quantidade) || quantidade < 0)
            return erro("QUANTIDADE_INVALIDA");
          const p = this.produto(String(d.nome), {
            categoria_id: this.categoriaSim(String(d.categoria ?? "Outros")),
            preco_venda: Number(d.preco_venda ?? 0),
            quantidade,
            ...(typeof d.preco_custo === "number"
              ? { preco_custo: d.preco_custo }
              : {}),
            ...(typeof d.estoque_minimo === "number"
              ? { estoque_minimo: d.estoque_minimo }
              : {}),
            ...(typeof d.codigo === "string" && d.codigo
              ? { codigo: d.codigo }
              : {}),
            ...(typeof d.tamanho === "string" ? { tamanho: d.tamanho } : {}),
            ...(typeof d.material === "string" ? { material: d.material } : {}),
            ...(typeof d.descricao === "string"
              ? { descricao: d.descricao }
              : {}),
            ...(typeof d.observacoes === "string"
              ? { observacoes: d.observacoes }
              : {}),
          });
          l.registro_criado_id = p.id;
          l.resultado = { acao: "criado" };
          criados++;
        } else if (l.decisao === "somar_estoque") {
          const p = this.produtos.find((x) => x.id === l.registro_existente_id);
          if (!p) return erro("NAO_ENCONTRADO");
          const qtd = Number(d.quantidade ?? 0);
          if (!Number.isInteger(qtd) || qtd < 1)
            return erro("QUANTIDADE_INVALIDA");
          this.mover(p, "entrada", qtd, "Importação de planilha");
          l.registro_criado_id = p.id;
          l.resultado = { acao: "somado", quantidade: qtd };
          somados++;
        } else {
          const p = this.produtos.find((x) => x.id === l.registro_existente_id);
          if (!p) return erro("NAO_ENCONTRADO");
          const antes = camposProduto(p);
          if (typeof d.nome === "string" && d.nome.trim() !== "")
            p.nome = d.nome;
          if (typeof d.categoria === "string" && d.categoria.trim() !== "")
            p.categoria_id = this.categoriaSim(d.categoria);
          if (typeof d.preco_venda === "number") p.preco_venda = d.preco_venda;
          if (typeof d.preco_custo === "number") p.preco_custo = d.preco_custo;
          if (typeof d.estoque_minimo === "number")
            p.estoque_minimo = d.estoque_minimo;
          if (typeof d.codigo === "string" && d.codigo !== "")
            p.codigo = d.codigo;
          if (typeof d.tamanho === "string") p.tamanho = d.tamanho;
          if (typeof d.material === "string") p.material = d.material;
          if (typeof d.descricao === "string") p.descricao = d.descricao;
          if (typeof d.observacoes === "string") p.observacoes = d.observacoes;
          l.registro_criado_id = p.id;
          l.resultado = { acao: "atualizado", antes, depois: camposProduto(p) };
          atualizados++;
        }
      } else if (l.decisao === "criar") {
        const c: Cliente = {
          id: `climp${String(++this.seq)}`,
          nome: String(d.nome),
          telefone: typeof d.telefone === "string" ? d.telefone : null,
          whatsapp: typeof d.whatsapp === "string" ? d.whatsapp : null,
          email: typeof d.email === "string" ? d.email : null,
          aniversario_dia:
            typeof d.aniversario_dia === "number" ? d.aniversario_dia : null,
          aniversario_mes:
            typeof d.aniversario_mes === "number" ? d.aniversario_mes : null,
          aniversario_ano:
            typeof d.aniversario_ano === "number" ? d.aniversario_ano : null,
          endereco: typeof d.endereco === "string" ? d.endereco : null,
          observacoes: typeof d.observacoes === "string" ? d.observacoes : null,
          aceita_mensagens: true,
          ativo: true,
          criado_em: new Date().toISOString(),
        };
        this.clientes.push(c);
        l.registro_criado_id = c.id;
        const valorDevido =
          typeof d.valor_devido === "number" ? d.valor_devido : 0;
        let saldoId: string | null = null;
        if (valorDevido > 0) {
          const vencimento =
            typeof d.vencimento === "string" && d.vencimento !== ""
              ? d.vencimento
              : "2026-12-17";
          this.divida(c, [{ vencimento, valor: valorDevido }]);
          saldoId = (this.vendas[0]?.id as string | undefined) ?? null;
        }
        l.resultado = {
          acao: "criado",
          ...(saldoId ? { saldo_id: saldoId } : {}),
        };
        criados++;
      } else {
        const c = this.clientes.find((x) => x.id === l.registro_existente_id);
        if (!c) return erro("NAO_ENCONTRADO");
        const antes = camposCliente(c);
        if (typeof d.nome === "string" && d.nome.trim() !== "") c.nome = d.nome;
        if (typeof d.telefone === "string") c.telefone = d.telefone;
        if (typeof d.whatsapp === "string") c.whatsapp = d.whatsapp;
        if (typeof d.email === "string") c.email = d.email;
        if (typeof d.aniversario_dia === "number")
          c.aniversario_dia = d.aniversario_dia;
        if (typeof d.aniversario_mes === "number")
          c.aniversario_mes = d.aniversario_mes;
        if (typeof d.aniversario_ano === "number")
          c.aniversario_ano = d.aniversario_ano;
        if (typeof d.endereco === "string") c.endereco = d.endereco;
        if (typeof d.observacoes === "string") c.observacoes = d.observacoes;
        l.registro_criado_id = c.id;
        const valorDevidoAtualizar =
          typeof d.valor_devido === "number" ? d.valor_devido : 0;
        let saldoIdAtualizar: string | null = null;
        if (valorDevidoAtualizar > 0) {
          const vencimento =
            typeof d.vencimento === "string" && d.vencimento !== ""
              ? d.vencimento
              : "2026-12-17";
          this.divida(c, [{ vencimento, valor: valorDevidoAtualizar }]);
          saldoIdAtualizar = (this.vendas[0]?.id as string | undefined) ?? null;
        }
        l.resultado = {
          acao: "atualizado",
          antes,
          depois: camposCliente(c),
          ...(saldoIdAtualizar ? { saldo_id: saldoIdAtualizar } : {}),
        };
        atualizados++;
      }
    }
    imp.status = "concluida";
    imp.concluida_em = new Date().toISOString();
    return ok({ criados, atualizados, somados, ignorados });
  }

  private desfazerImportacaoSimulada(id: string): Resposta {
    const imp = this.importacaoSim(id);
    if (!imp) return erro("NAO_ENCONTRADO");
    if (imp.status !== "concluida") return erro("IMPORTACAO_NAO_CONCLUIDA");
    const mantidos: { linha: number; nome: string; motivo: string }[] = [];
    let desfeitos = 0;
    for (const l of [...imp.linhas].sort((a, b) => b.numero - a.numero)) {
      const r = l.resultado;
      if (!r) continue;
      if (imp.tipo === "produtos") {
        if (r.acao === "criado") {
          const p = this.produtos.find((x) => x.id === l.registro_criado_id);
          if (!p) continue;
          if (this.semUso(p)) {
            this.produtos = this.produtos.filter((x) => x !== p);
            desfeitos++;
          } else {
            mantidos.push({
              linha: l.numero,
              nome: p.nome,
              motivo: "ja_vendido",
            });
          }
        } else if (r.acao === "somado") {
          const p = this.produtos.find((x) => x.id === l.registro_criado_id);
          if (!p) continue;
          const qtd = Number(r.quantidade ?? 0);
          if (p.quantidade >= qtd) {
            this.mover(p, "ajuste", -qtd, "Importação desfeita");
            desfeitos++;
          } else {
            mantidos.push({
              linha: l.numero,
              nome: p.nome,
              motivo: "estoque_ja_usado",
            });
          }
        } else {
          const p = this.produtos.find((x) => x.id === l.registro_criado_id);
          if (!p) continue;
          if (JSON.stringify(camposProduto(p)) === JSON.stringify(r.depois)) {
            Object.assign(p, r.antes as Partial<Produto>);
            desfeitos++;
          } else {
            mantidos.push({
              linha: l.numero,
              nome: p.nome,
              motivo: "alterado_depois",
            });
          }
        }
      } else {
        const c = this.clientes.find((x) => x.id === l.registro_criado_id);
        if (!c) continue;
        const saldoId = typeof r.saldo_id === "string" ? r.saldo_id : null;
        if (saldoId) {
          const venda = this.vendas.find((v) => v.id === saldoId);
          if (venda && (venda.pago as number) > 0) {
            mantidos.push({
              linha: l.numero,
              nome: c.nome,
              motivo: "saldo_ja_pago",
            });
            continue;
          }
          if (venda) this.vendas = this.vendas.filter((v) => v !== venda);
        }
        if (r.acao === "criado") {
          if (
            this.vendas.some(
              (v) => v.cliente_id === c.id && v.status !== "cancelada",
            )
          ) {
            mantidos.push({
              linha: l.numero,
              nome: c.nome,
              motivo: "ja_comprou",
            });
            continue;
          }
          this.clientes = this.clientes.filter((x) => x !== c);
          desfeitos++;
        } else if (
          JSON.stringify(camposCliente(c)) === JSON.stringify(r.depois)
        ) {
          Object.assign(c, r.antes as Partial<Cliente>);
          desfeitos++;
        } else {
          mantidos.push({
            linha: l.numero,
            nome: c.nome,
            motivo: "alterado_depois",
          });
        }
      }
    }
    imp.status = "desfeita";
    imp.desfeita_em = new Date().toISOString();
    return ok({ desfeitos, mantidos });
  }

  private parcelasDe(cliente: string) {
    return this.vendas
      .filter((v) => v.cliente_id === cliente && v.status !== "cancelada")
      .flatMap((v) =>
        (
          v.parcelas as {
            numero: number;
            vencimento: string;
            pendente: number;
          }[]
        )
          .filter((p) => p.pendente > 0)
          .map((p) => ({
            venda_id: v.id as string,
            numero: v.numero as number,
            tipo: v.tipo as string,
            numero_parcela: p.numero,
            vencimento: p.vencimento,
            pendente: p.pendente,
          })),
      )
      .sort((x, y) => x.vencimento.localeCompare(y.vencimento));
  }

  private registrarVenda(v: VendaPedido): Resposta {
    const faltas = v.itens.flatMap((it) => {
      const p = this.produtos.find((x) => x.id === it.produto_id);
      return p && !it.aceitar_sem_estoque && p.quantidade < it.quantidade
        ? [
            {
              produto_id: p.id,
              nome: p.nome,
              disponivel: p.quantidade,
              pedido: it.quantidade,
            },
          ]
        : [];
    });
    if (faltas.length) return erro("SEM_ESTOQUE", faltas);
    const bruto = v.itens.reduce(
      (t, it) => t + it.preco_unitario * it.quantidade,
      0,
    );
    const desconto = !v.desconto
      ? 0
      : v.desconto.tipo === "valor"
        ? (v.desconto.valor ?? 0)
        : Math.round((bruto * (v.desconto.pontos_base ?? 0)) / 10000);
    const total = bruto - desconto;
    if (total !== v.total_esperado) return erro("TOTAL_MUDOU", { total });
    const pago = v.recebimentos.reduce((t, r) => t + r.valor, 0);
    if (pago + v.parcelas_futuras.reduce((t, p) => t + p.valor, 0) !== total)
      return erro("SOMA_DIFERENTE", { saldo: total - pago });
    for (const it of v.itens) {
      const p = this.produtos.find((x) => x.id === it.produto_id);
      if (p) this.mover(p, "venda", -it.quantidade, null);
    }
    const c = this.clientes.find((x) => x.id === v.cliente_id);
    const id = `v${String(this.numeroVenda)}`;
    const numero = this.numeroVenda++;
    this.vendas.unshift({
      id,
      numero,
      tipo: "venda",
      cliente_id: c?.id ?? null,
      cliente: c?.nome ?? null,
      cliente_telefone: c?.whatsapp ?? c?.telefone ?? null,
      data_venda: v.data_venda ?? "2026-12-17",
      criado_em: new Date().toISOString(),
      status: "concluida",
      total,
      pago,
      saldo: total - pago,
      devolvido: 0,
      observacoes: v.observacoes,
      motivo_cancelamento: null,
      credito_disponivel: 0,
      corrigida_por: null,
      substitui: null,
      tem_devolucao: false,
      pode_desfazer: true,
      itens: v.itens.map((it, n) => ({
        id: `${id}-i${String(n)}`,
        produto_id: it.produto_id,
        descricao:
          this.produtos.find((x) => x.id === it.produto_id)?.nome ??
          it.descricao,
        quantidade: it.quantidade,
        preco_unitario: it.preco_unitario,
        desconto: n === 0 ? desconto : 0,
        total: it.preco_unitario * it.quantidade - (n === 0 ? desconto : 0),
      })),
      parcelas: v.parcelas_futuras.map((p, n) => ({
        numero: n + 1,
        vencimento: p.vencimento,
        valor: p.valor,
        pendente: p.valor,
      })),
      recebimentos: v.recebimentos.map((r, n) => ({
        id: `${id}-r${String(n)}`,
        natureza: "recebimento",
        valor: r.valor,
        data: "2026-12-17",
        forma:
          this.formas.find((f) => f.id === r.forma_pagamento_id)?.nome ?? "",
        forma_tipo:
          this.formas.find((f) => f.id === r.forma_pagamento_id)?.tipo ??
          "outra",
        forma_pagamento_id: r.forma_pagamento_id,
        parcelas_cartao: r.parcelas_cartao,
        grupo_id: null,
        outras_vendas: [],
        anulado_em: null,
        motivo_anulacao: null,
      })),
    });
    return ok({ id, numero, total, pago, saldo: total - pago });
  }
}

interface VendaPedido {
  cliente_id: string | null;
  data_venda: string | null;
  observacoes: string | null;
  total_esperado: number;
  itens: {
    produto_id: string | null;
    descricao: string | null;
    quantidade: number;
    preco_unitario: number;
    aceitar_sem_estoque: boolean;
  }[];
  desconto: { tipo: string; valor?: number; pontos_base?: number } | null;
  recebimentos: {
    forma_pagamento_id: string;
    valor: number;
    parcelas_cartao: number | null;
  }[];
  parcelas_futuras: { vencimento: string; valor: number }[];
}
