/**
 * Catálogo e clientes simulados em memória para os testes de tela. As regras de verdade (estoque pela
 * soma dos movimentos, chave única, arquivar e excluir) são testadas no banco (testes/banco); aqui só
 * o suficiente para as telas se comportarem como no sistema.
 */
interface Produto {
  id: string; nome: string; codigo: string; categoria_id: string; preco_venda: number; preco_custo: number | null;
  quantidade: number; estoque_minimo: number | null; tamanho: string | null; material: string | null;
  descricao: string | null; observacoes: string | null; fornecedor_id: string | null;
  imagem_path: string | null; miniatura_path: string | null; ativo: boolean; criado_em: string;
  historico: { id: string; tipo: string; quantidade: number; motivo: string | null; data: string; criado_em: string; ficaram: number; cliente: null }[];
}
interface Cliente {
  id: string; nome: string; telefone: string | null; whatsapp: string | null; email: string | null;
  aniversario_dia: number | null; aniversario_mes: number | null; aniversario_ano: number | null;
  endereco: string | null; observacoes: string | null; aceita_mensagens: boolean; ativo: boolean; criado_em: string;
}

export interface Resposta { status: number; corpo: unknown }

const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const casa = (alvo: string, texto: string | null) => !texto || normalizar(texto).split(/\s+/).filter(Boolean).every((w) => normalizar(alvo).includes(w));
const erro = (codigo: string, detalhe?: unknown): Resposta => ({ status: 400, corpo: { code: 'P0001', message: codigo, details: detalhe === undefined ? null : JSON.stringify(detalhe) } });
const ok = (corpo: unknown): Resposta => ({ status: 200, corpo });

export class CatalogoSimulado {
  categorias = [
    { id: 'c-joias', nome: 'Joias', categoria_pai_id: null as string | null, ordem: 1, ativa: true },
    { id: 'c-oculos', nome: 'Óculos de sol', categoria_pai_id: null as string | null, ordem: 2, ativa: true },
    { id: 'c-outros', nome: 'Outros', categoria_pai_id: null as string | null, ordem: 3, ativa: true },
    { id: 'c-aneis', nome: 'Anéis', categoria_pai_id: 'c-joias' as string | null, ordem: 1, ativa: true },
    { id: 'c-brincos', nome: 'Brincos', categoria_pai_id: 'c-joias' as string | null, ordem: 2, ativa: true },
  ];
  fornecedores: { id: string; nome: string; telefone: string | null; observacoes: string | null; ativo: boolean }[] = [];
  produtos: Produto[] = [];
  clientes: Cliente[] = [];
  /** Quantidade que muda "por fora", para simular outra tela vendendo (CA-06). */
  vendaPorFora: { produto: string; quantidade: number } | null = null;
  /** Falhar o envio de foto, para testar "Tentar de novo". */
  falharFoto = false;
  fotosEnviadas: string[] = [];
  formas = [
    { id: 'f-dinheiro', nome: 'Dinheiro', tipo: 'dinheiro', taxa_pontos_base: 0, ordem: 1, ativa: true },
    { id: 'f-pix', nome: 'Pix', tipo: 'pix', taxa_pontos_base: 0, ordem: 2, ativa: true },
    { id: 'f-credito', nome: 'Cartão de crédito', tipo: 'credito', taxa_pontos_base: 0, ordem: 3, ativa: true },
    { id: 'f-debito', nome: 'Cartão de débito', tipo: 'debito', taxa_pontos_base: 0, ordem: 4, ativa: true },
    { id: 'f-credito-cliente', nome: 'Crédito da cliente', tipo: 'credito_cliente', taxa_pontos_base: 0, ordem: 5, ativa: true },
  ];
  configuracoes = {
    nome_negocio: 'Marilda Joias', telefone_suporte: '48999330538', desconto_alerta_percentual: 10,
    mensagem_cobranca: 'Oi, {nome}!', mensagem_comprovante: 'Oi, {nome}! Segue o comprovante da sua compra.',
  };
  /** Crédito por cliente (id → centavos). */
  creditos = new Map<string, number>();
  vendas: Record<string, unknown>[] = [];
  private numeroVenda = 1;
  private seq = 1001;
  private chaves = new Map<string, unknown>();

  private idem(chave: string | undefined, f: () => Resposta): Resposta {
    if (chave && this.chaves.has(chave)) return ok(this.chaves.get(chave));
    const r = f();
    if (chave && r.status === 200) this.chaves.set(chave, r.corpo);
    return r;
  }

  cliente(nome: string, telefone: string | null = '48999990000'): Cliente {
    const c: Cliente = { id: `c${String(this.clientes.length + 1)}`, nome, telefone, whatsapp: telefone, email: null, aniversario_dia: null,
      aniversario_mes: null, aniversario_ano: null, endereco: null, observacoes: null, aceita_mensagens: true, ativo: true, criado_em: '2026-12-01T12:00:00Z' };
    this.clientes.push(c);
    return c;
  }

  /** Dívida antiga já anotada, com parcelas nos vencimentos dados. */
  divida(cliente: Cliente, parcelas: { vencimento: string; valor: number }[]): void {
    const total = parcelas.reduce((t, p) => t + p.valor, 0);
    const id = `v${String(this.numeroVenda)}`;
    this.vendas.unshift({ id, numero: this.numeroVenda++, tipo: 'saldo_anterior', cliente_id: cliente.id, cliente: cliente.nome, data_venda: '2026-11-01',
      criado_em: '2026-11-01T12:00:00Z', status: 'concluida', total, pago: 0, saldo: total, itens: [], recebimentos: [], observacoes: null,
      parcelas: parcelas.map((p, n) => ({ numero: n + 1, vencimento: p.vencimento, valor: p.valor, pendente: p.valor })) });
  }

  produto(nome: string, dados: Partial<Produto> = {}): Produto {
    const id = `p${String(this.seq)}`;
    const p: Produto = {
      id, nome, codigo: String(this.seq++), categoria_id: 'c-aneis', preco_venda: 8990, preco_custo: null, quantidade: 0,
      estoque_minimo: null, tamanho: null, material: null, descricao: null, observacoes: null, fornecedor_id: null,
      imagem_path: null, miniatura_path: null, ativo: true, criado_em: '2026-12-17T12:00:00Z', historico: [], ...dados,
    };
    if (p.quantidade > 0) this.mover(p, 'estoque_inicial', p.quantidade, null, false);
    this.produtos.push(p);
    return p;
  }

  private mover(p: Produto, tipo: string, q: number, motivo: string | null, somar = true) {
    if (somar) p.quantidade += q;
    p.historico.unshift({ id: crypto.randomUUID(), tipo, quantidade: q, motivo, data: '2026-12-17', criado_em: new Date().toISOString(), ficaram: p.quantidade, cliente: null });
  }

  private semUso(p: Produto) { return p.historico.every((m) => m.tipo === 'estoque_inicial'); }

  tabela(nome: string): Resposta | null {
    if (nome === 'categorias') return ok(this.categorias);
    if (nome === 'formas_pagamento') return ok(this.formas);
    if (nome === 'configuracoes') return ok(this.configuracoes);
    if (nome === 'fornecedores') return ok([...this.fornecedores].sort((a, b) => a.nome.localeCompare(b.nome)));
    return null;
  }

  rpc(nome: string, a: Record<string, unknown>): Resposta | null {
    const chave = a.p_chave as string | undefined;
    const s = (k: string) => (a[k] ?? null) as string | null;
    switch (nome) {
      case 'buscar_produtos': {
        const situacao = s('p_situacao') ?? 'ativos';
        const cat = s('p_categoria');
        const lista = this.produtos
          .filter((p) => casa(`${p.nome} ${p.codigo} ${p.tamanho ?? ''} ${p.material ?? ''}`, s('p_texto')))
          .filter((p) => !cat || p.categoria_id === cat || this.categorias.find((c) => c.id === p.categoria_id)?.categoria_pai_id === cat)
          .filter((p) => situacao === 'arquivados' ? !p.ativo : situacao === 'acabando' ? p.ativo && p.estoque_minimo !== null && p.quantidade > 0 && p.quantidade <= p.estoque_minimo
            : situacao === 'acabou' ? p.ativo && p.quantidade === 0 : p.ativo)
          .sort((x, y) => x.nome.localeCompare(y.nome) || x.id.localeCompare(y.id))
          .filter((p) => !s('p_cursor_nome') || p.nome.localeCompare(s('p_cursor_nome') ?? '') > 0 || (p.nome === s('p_cursor_nome') && p.id > (s('p_cursor_id') ?? '')))
          .slice(0, (a.p_limite as number | undefined) ?? 30);
        return ok(lista.map((p) => ({ ...p, categoria: this.categorias.find((c) => c.id === p.categoria_id)?.nome ?? '' })));
      }
      case 'sugestoes_produto': {
        const campo = s('p_campo') as 'nome' | 'tamanho' | 'material';
        return ok([...new Set(this.produtos.map((p) => p[campo]).filter((v): v is string => Boolean(v) && casa(v ?? '', s('p_texto'))))].slice(0, 8));
      }
      case 'detalhe_produto': {
        const p = this.produtos.find((x) => x.id === s('p_id'));
        if (!p) return erro('NAO_ENCONTRADO');
        const c = this.categorias.find((x) => x.id === p.categoria_id);
        return ok({ ...p, categoria: c?.nome ?? '', categoria_pai_id: c?.categoria_pai_id ?? null,
          fornecedor: this.fornecedores.find((f) => f.id === p.fornecedor_id)?.nome ?? null, pode_excluir: this.semUso(p) });
      }
      case 'salvar_produto': return this.idem(chave, () => {
        const d = a.p_dados as Partial<Produto> & { categoria_id: string };
        if (!d.nome || d.nome.trim().length < 2) return erro('NOME_INVALIDO');
        if (!d.preco_venda) return erro('PRECO_INVALIDO');
        if (d.codigo && this.produtos.some((p) => p.id !== s('p_id') && normalizar(p.codigo) === normalizar(d.codigo ?? ''))) return erro('CODIGO_REPETIDO');
        const id = s('p_id');
        if (id) {
          const p = this.produtos.find((x) => x.id === id);
          if (!p) return erro('NAO_ENCONTRADO');
          Object.assign(p, { ...d, codigo: d.codigo ?? p.codigo, quantidade: p.quantidade });
          return ok({ id: p.id, codigo: p.codigo });
        }
        const { codigo, ...resto } = d;
        const p = this.produto(d.nome, { ...resto, ...(codigo ? { codigo } : {}), quantidade: (a.p_quantidade_inicial as number | undefined) ?? 0 });
        return ok({ id: p.id, codigo: p.codigo });
      });
      case 'ajustar_estoque': return this.idem(chave, () => {
        const p = this.produtos.find((x) => x.id === s('p_produto'));
        if (!p) return erro('NAO_ENCONTRADO');
        if (this.vendaPorFora?.produto === p.id) {
          this.mover(p, 'venda', -this.vendaPorFora.quantidade, null);
          this.vendaPorFora = null;
        }
        if (a.p_quantidade_vista !== p.quantidade) return erro('ESTOQUE_MUDOU');
        const q = a.p_quantidade as number;
        const tipo = s('p_tipo');
        const dif = tipo === 'entrada' ? q : tipo === 'perda' ? -q : q - p.quantidade;
        if (tipo === 'perda' && !s('p_motivo')) return erro('MOTIVO_OBRIGATORIO');
        if (Math.abs(dif) >= 10 && !a.p_confirmado) return erro('CONFIRMACAO_NECESSARIA');
        const de = p.quantidade;
        this.mover(p, tipo === 'contagem' ? 'ajuste' : (tipo ?? ''), dif, s('p_motivo'));
        return ok({ de, para: p.quantidade });
      });
      case 'arquivar_produto': return this.idem(chave, () => {
        const p = this.produtos.find((x) => x.id === s('p_id'));
        if (!p) return erro('NAO_ENCONTRADO');
        p.ativo = !(a.p_arquivar ?? true);
        return ok({ id: p.id, ativo: p.ativo });
      });
      case 'excluir_produto': return this.idem(chave, () => {
        const p = this.produtos.find((x) => x.id === s('p_id'));
        if (!p) return erro('NAO_ENCONTRADO');
        if (!this.semUso(p)) return erro('PRODUTO_COM_HISTORICO');
        this.produtos = this.produtos.filter((x) => x !== p);
        return ok({ id: p.id, excluido: true });
      });
      case 'definir_imagem_produto': {
        const p = this.produtos.find((x) => x.id === s('p_id'));
        if (!p) return erro('NAO_ENCONTRADO');
        p.imagem_path = s('p_imagem');
        p.miniatura_path = s('p_miniatura');
        return ok({ id: p.id });
      }
      case 'salvar_fornecedor': return this.idem(chave, () => {
        const d = a.p_dados as { nome: string; telefone?: string; observacoes?: string; ativo?: boolean };
        if (this.fornecedores.some((f) => f.id !== s('p_id') && normalizar(f.nome) === normalizar(d.nome))) return erro('FORNECEDOR_REPETIDO');
        const existente = this.fornecedores.find((f) => f.id === s('p_id'));
        if (existente) { Object.assign(existente, { nome: d.nome, telefone: d.telefone || null, observacoes: d.observacoes || null, ativo: d.ativo ?? true }); return ok({ id: existente.id }); }
        const id = `f${String(this.fornecedores.length + 1)}`;
        this.fornecedores.push({ id, nome: d.nome, telefone: d.telefone || null, observacoes: d.observacoes || null, ativo: true });
        return ok({ id });
      });
      case 'salvar_categoria': return this.idem(chave, () => {
        const d = a.p_dados as { nome: string; categoria_pai_id: string | null; ativa?: boolean };
        if (this.categorias.some((c) => c.id !== s('p_id') && c.categoria_pai_id === d.categoria_pai_id && normalizar(c.nome) === normalizar(d.nome))) return erro('CATEGORIA_REPETIDA');
        const existente = this.categorias.find((c) => c.id === s('p_id'));
        if (existente) { Object.assign(existente, { nome: d.nome, categoria_pai_id: d.categoria_pai_id, ativa: d.ativa ?? true }); return ok({ id: existente.id }); }
        const id = `c${String(this.categorias.length + 1)}`;
        this.categorias.push({ id, nome: d.nome, categoria_pai_id: d.categoria_pai_id, ordem: 99, ativa: true });
        return ok({ id });
      });
      case 'buscar_clientes': {
        const texto = (s('p_texto') ?? '').replace(/[()\-.]/g, '');
        const lista = this.clientes
          .filter((c) => c.ativo === !a.p_arquivados && casa(`${c.nome} ${c.telefone ?? ''} ${c.whatsapp ?? ''}`, texto || null))
          .filter(() => !a.p_com_saldo)
          .sort((x, y) => x.nome.localeCompare(y.nome));
        return ok(lista.map((c) => ({ id: c.id, nome: c.nome, telefone: c.telefone, whatsapp: c.whatsapp, saldo: 0, ativo: c.ativo })));
      }
      case 'parecidos_cliente': {
        const tel = s('p_telefone');
        const nomeN = normalizar(s('p_nome') ?? '');
        return ok(this.clientes.filter((c) => c.id !== s('p_ignorar') && ((tel && (c.telefone === tel || c.whatsapp === tel)) || normalizar(c.nome) === nomeN))
          .map((c) => ({ id: c.id, nome: c.nome, telefone: c.telefone, motivo: tel && (c.telefone === tel || c.whatsapp === tel) ? 'telefone' : 'nome' })));
      }
      case 'salvar_cliente': return this.idem(chave, () => {
        const d = a.p_dados as Omit<Cliente, 'id' | 'ativo' | 'criado_em'>;
        if (!d.nome || d.nome.trim().length < 2) return erro('NOME_INVALIDO');
        const existente = this.clientes.find((c) => c.id === s('p_id'));
        if (existente) { Object.assign(existente, d); return ok({ id: existente.id }); }
        const id = `cl${String(this.clientes.length + 1)}`;
        this.clientes.push({ ...d, id, ativo: true, criado_em: '2026-12-17T12:00:00Z' });
        return ok({ id });
      });
      case 'ficha_cliente': {
        const c = this.clientes.find((x) => x.id === s('p_id'));
        if (!c) return erro('NAO_ENCONTRADO');
        const minhas = this.vendas.filter((v) => v.cliente_id === c.id && v.status !== 'cancelada');
        const parcelas = this.parcelasDe(c.id);
        const hoje = new Date().toISOString().slice(0, 10);
        return ok({
          ...c, saldo: parcelas.reduce((t, p) => t + p.pendente, 0), credito: this.creditos.get(c.id) ?? 0,
          atrasado: parcelas.filter((p) => p.vencimento < hoje).reduce((t, p) => t + p.pendente, 0),
          parcelas: parcelas.map((p) => ({ ...p, valor: p.pendente })),
          compras: minhas.map((v) => ({ id: v.id, numero: v.numero, tipo: v.tipo, data_venda: v.data_venda, total: v.total, saldo: v.saldo, status: v.status, corrigida: false, pecas: (v.itens as unknown[]).length })),
          resumo: { total_comprado: minhas.filter((v) => v.tipo === 'venda').reduce((t, v) => t + (v.total as number), 0), quantidade: minhas.filter((v) => v.tipo === 'venda').length, ultima_compra: (minhas.find((v) => v.tipo === 'venda')?.data_venda as string | undefined) ?? null },
        });
      }
      case 'painel_inicial': {
        const vendas = this.vendas.filter((v) => v.tipo === 'venda' && v.status !== 'cancelada');
        const soma = (l: Record<string, unknown>[], k: string) => l.reduce((t, v) => t + (v[k] as number), 0);
        const hoje = vendas.filter((v) => v.data_venda === '2026-12-17');
        const mes = vendas.filter((v) => String(v.data_venda).startsWith('2026-12'));
        const parcelas = this.clientes.flatMap((c) => this.parcelasDe(c.id).map((p) => ({ ...p, cliente_id: c.id, cliente: c.nome })));
        return ok({
          hoje: '2026-12-17',
          vendido_hoje: { valor: soma(hoje, 'total'), quantidade: hoje.length },
          vendido_mes: { valor: soma(mes, 'total'), quantidade: mes.length, recebido: soma(mes, 'pago') },
          a_receber: { total: parcelas.reduce((t, p) => t + p.pendente, 0), atrasado: parcelas.filter((p) => p.vencimento < '2026-12-17').reduce((t, p) => t + p.pendente, 0) },
          totais: { clientes: this.clientes.length, produtos: this.produtos.length },
          receber_agora: parcelas.filter((p) => p.pendente > 0 && p.vencimento <= '2026-12-24').slice(0, 5)
            .map((p) => ({ venda_id: p.venda_id, cliente_id: p.cliente_id, cliente: p.cliente, vencimento: p.vencimento, valor: p.pendente, numero: p.numero })),
          ultimas_vendas: vendas.slice(0, 5).map((v) => ({ id: v.id, numero: v.numero, data_venda: v.data_venda, cliente: v.cliente ?? null, total: v.total, saldo: v.saldo, status: v.status })),
          avisos: { acabando: this.produtos.filter((p) => p.quantidade > 0 && p.estoque_minimo !== null && p.quantidade <= p.estoque_minimo).length, acabou: this.produtos.filter((p) => p.quantidade === 0).length },
          mais_vendidos: [],
          tem_vendas: vendas.length > 0,
        });
      }
      case 'a_receber': {
        return ok(this.clientes.flatMap((c) => this.parcelasDe(c.id).map((p) => ({ ...p, cliente_id: c.id, cliente: c.nome, telefone: c.whatsapp ?? c.telefone }))));
      }
      case 'registrar_recebimento': return this.idem(chave, () => {
        const valor = a.p_valor as number;
        const abertas = this.parcelasDe(s('p_cliente') ?? '').filter((p) => !s('p_venda') || p.venda_id === s('p_venda'));
        const saldo = abertas.reduce((t, p) => t + p.pendente, 0);
        if (valor <= 0) return erro('VALOR_INVALIDO');
        if (valor > saldo) return erro('VALOR_ACIMA_DO_SALDO', { saldo });
        const distribuicao: { venda_id: string; numero: number; valor: number }[] = [];
        let resta = valor;
        for (const p of abertas.sort((x, y) => x.vencimento.localeCompare(y.vencimento))) {
          if (resta <= 0) break;
          const parte = Math.min(resta, p.pendente);
          const v = this.vendas.find((x) => x.id === p.venda_id)!;
          const parc = (v.parcelas as { numero: number; pendente: number }[]).find((x) => x.numero === p.numero_parcela)!;
          parc.pendente -= parte;
          Object.assign(v, { pago: (v.pago as number) + parte, saldo: (v.saldo as number) - parte });
          (v.recebimentos as unknown[]).push({ id: `${String(v.id)}-r${String((v.recebimentos as unknown[]).length)}`, natureza: 'recebimento', valor: parte, data: s('p_data'), forma: this.formas.find((f) => f.id === s('p_forma'))?.nome ?? '', anulado_em: null, motivo_anulacao: null });
          const d = distribuicao.find((x) => x.venda_id === v.id);
          if (d) d.valor += parte; else distribuicao.push({ venda_id: v.id as string, numero: v.numero as number, valor: parte });
          resta -= parte;
        }
        return ok({ grupo_id: crypto.randomUUID(), distribuicao, saldo_restante: saldo - valor });
      });
      case 'registrar_saldo_anterior': return this.idem(chave, () => {
        const c = this.clientes.find((x) => x.id === s('p_cliente'));
        if (!c) return erro('NAO_ENCONTRADO');
        const total = a.p_valor as number;
        const ps = a.p_parcelas as { vencimento: string; valor: number }[];
        if (ps.reduce((t, p) => t + p.valor, 0) !== total) return erro('SOMA_DIFERENTE');
        const id = `v${String(this.numeroVenda)}`;
        const numero = this.numeroVenda++;
        this.vendas.unshift({ id, numero, tipo: 'saldo_anterior', cliente_id: c.id, cliente: c.nome, data_venda: s('p_data'), criado_em: new Date().toISOString(),
          status: 'concluida', total, pago: 0, saldo: total, itens: [], recebimentos: [], observacoes: s('p_observacoes'),
          parcelas: ps.map((p, n) => ({ numero: n + 1, vencimento: p.vencimento, valor: p.valor, pendente: p.valor })) });
        return ok({ id, numero });
      });
      case 'arquivar_cliente': return this.idem(chave, () => {
        const c = this.clientes.find((x) => x.id === s('p_id'));
        if (!c) return erro('NAO_ENCONTRADO');
        c.ativo = !(a.p_arquivar ?? true);
        return ok({ id: c.id, ativo: c.ativo });
      });
      case 'registrar_venda': return this.idem(chave, () => this.registrarVenda(a.p_venda as VendaPedido));
      case 'detalhe_venda': {
        const v = this.vendas.find((x) => x.id === s('p_id'));
        return v ? ok(v) : erro('NAO_ENCONTRADO');
      }
      case 'desfazer_venda': return this.idem(chave, () => {
        const i = this.vendas.findIndex((x) => x.id === s('p_venda'));
        const v = this.vendas[i];
        if (!v) return erro('NAO_ENCONTRADO');
        for (const it of v.itens as { produto_id: string | null; quantidade: number }[]) {
          const p = this.produtos.find((x) => x.id === it.produto_id);
          if (p) this.mover(p, 'venda_desfeita', it.quantidade, null);
        }
        this.vendas.splice(i, 1);
        return ok({ id: v.id });
      });
      case 'listar_vendas': {
        const f = a.p_filtro as { texto: string | null; situacao: string; de: string | null; ate: string | null };
        const t = (f.texto ?? '').toLowerCase();
        const lista = this.vendas.filter((v) => !v.corrigida_por || f.situacao === 'canceladas').filter((v) => {
          if (f.situacao === 'canceladas' ? v.status !== 'cancelada' : f.situacao === 'falta_receber' && (v.status === 'cancelada' || (v.saldo as number) <= 0)) return false;
          if (f.de && (v.data_venda as string) < f.de) return false;
          if (f.ate && (v.data_venda as string) > f.ate) return false;
          return !t || String(v.numero) === t || ((v.cliente as string | null) ?? '').toLowerCase().includes(t);
        });
        return ok(lista.map((v) => ({ id: v.id, numero: v.numero, data_venda: v.data_venda, criado_em: v.criado_em, cliente_id: v.cliente_id, cliente: v.cliente,
          total: v.total, pago: v.pago, saldo: v.saldo, status: v.status, corrigida: Boolean(v.substitui),
          pecas: (v.itens as { descricao: string }[]).map((i) => i.descricao).join(', ') })));
      }
      case 'cancelar_venda': return this.idem(chave, () => {
        const v = this.vendas.find((x) => x.id === s('p_venda'));
        if (!v) return erro('NAO_ENCONTRADO');
        if (v.status === 'cancelada') return erro('VENDA_JA_CANCELADA');
        if (v.tem_devolucao) return erro('VENDA_COM_DEVOLUCAO');
        if (!s('p_motivo')) return erro('MOTIVO_OBRIGATORIO');
        if ((v.pago as number) > 0 && !a.p_destino) return erro('DESTINO_OBRIGATORIO');
        for (const it of v.itens as { produto_id: string | null; quantidade: number }[]) {
          const p = this.produtos.find((x) => x.id === it.produto_id);
          if (p) this.mover(p, 'cancelamento', it.quantidade, null);
        }
        Object.assign(v, { status: 'cancelada', motivo_cancelamento: s('p_motivo'), saldo: 0, pode_desfazer: false });
        return ok({ id: v.id });
      });
      case 'editar_venda': return this.idem(chave, () => {
        const v = this.vendas.find((x) => x.id === s('p_venda'));
        if (!v) return erro('NAO_ENCONTRADO');
        const c = this.clientes.find((x) => x.id === a.p_cliente);
        if (!c && (v.saldo as number) > 0) return erro('CLIENTE_OBRIGATORIO');
        Object.assign(v, { observacoes: a.p_observacoes ?? null, cliente_id: c?.id ?? null, cliente: c?.nome ?? null });
        return ok({ id: v.id });
      });
      case 'alterar_vencimentos': return this.idem(chave, () => {
        const v = this.vendas.find((x) => x.id === s('p_venda'));
        if (!v) return erro('NAO_ENCONTRADO');
        const ps = a.p_parcelas as { vencimento: string; valor: number }[];
        if (ps.reduce((t, p) => t + p.valor, 0) !== v.saldo) return erro('SOMA_DIFERENTE');
        v.parcelas = ps.map((p, n) => ({ numero: n + 1, vencimento: p.vencimento, valor: p.valor, pendente: p.valor }));
        return ok({ id: v.id });
      });
      case 'anular_recebimento': return this.idem(chave, () => {
        if (!s('p_motivo')) return erro('MOTIVO_OBRIGATORIO');
        for (const v of this.vendas) {
          const r = (v.recebimentos as { id: string; valor: number; anulado_em: string | null; motivo_anulacao: string | null }[]).find((x) => x.id === s('p_recebimento'));
          if (!r) continue;
          if (r.anulado_em) return erro('JA_ANULADO');
          Object.assign(r, { anulado_em: new Date().toISOString(), motivo_anulacao: s('p_motivo') });
          Object.assign(v, { pago: (v.pago as number) - r.valor, saldo: (v.saldo as number) + r.valor });
          return ok({ id: r.id });
        }
        return erro('NAO_ENCONTRADO');
      });
      default: return null;
    }
  }

  private parcelasDe(cliente: string) {
    return this.vendas.filter((v) => v.cliente_id === cliente && v.status !== 'cancelada').flatMap((v) =>
      (v.parcelas as { numero: number; vencimento: string; pendente: number }[]).filter((p) => p.pendente > 0).map((p) => ({
        venda_id: v.id as string, numero: v.numero as number, tipo: v.tipo as string, numero_parcela: p.numero, vencimento: p.vencimento, pendente: p.pendente })))
      .sort((x, y) => x.vencimento.localeCompare(y.vencimento));
  }

  private registrarVenda(v: VendaPedido): Resposta {
    const faltas = v.itens.flatMap((it) => {
      const p = this.produtos.find((x) => x.id === it.produto_id);
      return p && !it.aceitar_sem_estoque && p.quantidade < it.quantidade ? [{ produto_id: p.id, nome: p.nome, disponivel: p.quantidade, pedido: it.quantidade }] : [];
    });
    if (faltas.length) return erro('SEM_ESTOQUE', faltas);
    const bruto = v.itens.reduce((t, it) => t + it.preco_unitario * it.quantidade, 0);
    const desconto = !v.desconto ? 0 : v.desconto.tipo === 'valor' ? v.desconto.valor ?? 0 : Math.round(bruto * (v.desconto.pontos_base ?? 0) / 10000);
    const total = bruto - desconto;
    if (total !== v.total_esperado) return erro('TOTAL_MUDOU', { total });
    const pago = v.recebimentos.reduce((t, r) => t + r.valor, 0);
    if (pago + v.parcelas_futuras.reduce((t, p) => t + p.valor, 0) !== total) return erro('SOMA_DIFERENTE', { saldo: total - pago });
    for (const it of v.itens) {
      const p = this.produtos.find((x) => x.id === it.produto_id);
      if (p) this.mover(p, 'venda', -it.quantidade, null);
    }
    const c = this.clientes.find((x) => x.id === v.cliente_id);
    const id = `v${String(this.numeroVenda)}`;
    const numero = this.numeroVenda++;
    this.vendas.unshift({
      id, numero, tipo: 'venda', cliente_id: c?.id ?? null, cliente: c?.nome ?? null, cliente_telefone: c?.whatsapp ?? c?.telefone ?? null,
      data_venda: v.data_venda ?? '2026-12-17', criado_em: new Date().toISOString(), status: 'concluida', total, pago, saldo: total - pago,
      devolvido: 0, observacoes: v.observacoes, motivo_cancelamento: null, credito_disponivel: 0, corrigida_por: null, substitui: null,
      tem_devolucao: false, pode_desfazer: true,
      itens: v.itens.map((it, n) => ({ id: `${id}-i${String(n)}`, produto_id: it.produto_id, descricao: this.produtos.find((x) => x.id === it.produto_id)?.nome ?? it.descricao, quantidade: it.quantidade, preco_unitario: it.preco_unitario, desconto: n === 0 ? desconto : 0, total: it.preco_unitario * it.quantidade - (n === 0 ? desconto : 0) })),
      parcelas: v.parcelas_futuras.map((p, n) => ({ numero: n + 1, vencimento: p.vencimento, valor: p.valor, pendente: p.valor })),
      recebimentos: v.recebimentos.map((r, n) => ({ id: `${id}-r${String(n)}`, natureza: 'recebimento', valor: r.valor, data: '2026-12-17', forma: this.formas.find((f) => f.id === r.forma_pagamento_id)?.nome ?? '', forma_tipo: this.formas.find((f) => f.id === r.forma_pagamento_id)?.tipo ?? 'outra', forma_pagamento_id: r.forma_pagamento_id, parcelas_cartao: r.parcelas_cartao, grupo_id: null, outras_vendas: [], anulado_em: null, motivo_anulacao: null })),
    });
    return ok({ id, numero, total, pago, saldo: total - pago });
  }
}

interface VendaPedido {
  cliente_id: string | null; data_venda: string | null; observacoes: string | null; total_esperado: number;
  itens: { produto_id: string | null; descricao: string | null; quantidade: number; preco_unitario: number; aceitar_sem_estoque: boolean }[];
  desconto: { tipo: string; valor?: number; pontos_base?: number } | null;
  recebimentos: { forma_pagamento_id: string; valor: number; parcelas_cartao: number | null }[];
  parcelas_futuras: { vencimento: string; valor: number }[];
}
