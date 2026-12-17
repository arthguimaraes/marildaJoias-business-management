/** Campos de cada tipo de importação, na ordem do modelo (16.2). */
export type TipoImportacao = 'produtos' | 'clientes';

export type Campo = {
  chave: string;
  titulo: string;
  obrigatorio: boolean;
  /** Pergunta da etapa "Conferir as colunas" (16.3). */
  pergunta: string;
  sinonimos: string[];
  limite?: number | undefined;
  ajuda: string;
};

const p = (chave: string, titulo: string, obrigatorio: boolean, sinonimos: string[], ajuda: string, limite?: number): Campo => ({
  chave, titulo, obrigatorio, sinonimos, ajuda, limite,
  pergunta: `Qual coluna tem ${titulo.toLowerCase()}?`,
});

export const CAMPOS: Record<TipoImportacao, Campo[]> = {
  produtos: [
    p('nome', 'Nome', true, ['nome', 'produto', 'peca', 'item', 'nome do produto'], 'Nome da peça, como aparece na venda.', 120),
    p('categoria', 'Categoria', true, ['categoria', 'tipo', 'grupo'], 'Por exemplo: Anel, Brinco, Óculos.', 40),
    p('preco_venda', 'Preço de venda', true, ['preco de venda', 'preco', 'valor', 'valor de venda', 'venda', 'preco venda'], 'Exemplo: 150 ou 150,90.'),
    p('quantidade', 'Quantidade', true, ['quantidade', 'qtd', 'qtde', 'quant', 'estoque', 'qtd em estoque'], 'Quantas peças tem agora. Número inteiro.'),
    p('preco_custo', 'Preço de custo', false, ['preco de custo', 'custo', 'valor de custo', 'preco custo'], 'Quanto pagou na peça. Pode ficar em branco.'),
    p('codigo', 'Código', false, ['codigo', 'cod', 'referencia', 'ref', 'sku'], 'Código da etiqueta. Pode ficar em branco.', 30),
    p('tamanho', 'Tamanho', false, ['tamanho', 'tam', 'aro', 'numero'], 'Exemplo: aro 16.', 40),
    p('material', 'Material', false, ['material', 'metal'], 'Exemplo: prata 925.', 80),
    p('fornecedor', 'Fornecedor', false, ['fornecedor', 'fornec', 'marca'], 'De quem comprou.', 80),
    p('estoque_minimo', 'Avisar quando restarem', false, ['avisar quando restarem', 'estoque minimo', 'minimo', 'min'], 'Quantidade que dispara o aviso de estoque baixo.'),
    p('descricao', 'Descrição', false, ['descricao', 'detalhes'], 'Detalhes da peça.', 500),
    p('observacoes', 'Observações', false, ['observacoes', 'observacao', 'obs', 'anotacoes'], 'Anotações internas.', 500),
  ],
  clientes: [
    p('nome', 'Nome', true, ['nome', 'cliente', 'nome da cliente', 'nome do cliente', 'nome completo'], 'Nome da cliente.', 120),
    p('telefone', 'Telefone', false, ['telefone', 'fone', 'tel', 'contato'], 'Com DDD. Exemplo: (48) 99999-1234.'),
    p('whatsapp', 'WhatsApp', false, ['whatsapp', 'whats', 'zap', 'celular', 'cel'], 'Se for diferente do telefone.'),
    p('email', 'E-mail', false, ['email', 'e-mail', 'e mail'], 'Pode ficar em branco.', 120),
    p('aniversario', 'Aniversário', false, ['aniversario', 'nascimento', 'data de nascimento', 'niver', 'data nasc'], 'Dia/mês, com ou sem ano. Exemplo: 15/03.'),
    p('endereco', 'Endereço', false, ['endereco', 'rua', 'end'], 'Pode ficar em branco.', 300),
    p('observacoes', 'Observações', false, ['observacoes', 'observacao', 'obs', 'anotacoes'], 'Anotações internas.', 500),
    p('valor_devido', 'Valor que já deve', false, ['valor que ja deve', 'deve', 'divida', 'saldo', 'valor devido', 'fiado'], 'Quanto a cliente já devia antes do sistema.'),
    p('vencimento', 'Vencimento', false, ['vencimento', 'vence', 'data de vencimento'], 'Quando vence o valor que já deve. Dia/mês/ano.'),
  ],
};

/** Sem acento, minúsculo, sem pontuação e espaços repetidos. */
export function normalizarNome(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Para cada campo, o índice da coluna reconhecida no cabeçalho (ou ausente). */
export type Mapa = Record<string, number>;

export function reconhecerColunas(tipo: TipoImportacao, cabecalho: string[]): Mapa {
  const mapa: Mapa = {};
  const usados = new Set<number>();
  const nomes = cabecalho.map((c) => normalizarNome(c.replace(/\*/g, '')));
  // Primeiro o nome exato do modelo; depois os sinônimos; por último "começa com".
  const testes: ((n: string, c: Campo) => boolean)[] = [
    (n, c) => n === normalizarNome(c.titulo),
    (n, c) => c.sinonimos.includes(n),
    (n, c) => c.sinonimos.some((s) => s.length >= 4 && n.startsWith(s + ' ')),
  ];
  for (const teste of testes) {
    for (const campo of CAMPOS[tipo]) {
      if (campo.chave in mapa) continue;
      const i = nomes.findIndex((n, idx) => !usados.has(idx) && n !== '' && teste(n, campo));
      if (i >= 0) {
        mapa[campo.chave] = i;
        usados.add(i);
      }
    }
  }
  return mapa;
}

/** Campos obrigatórios que não foram achados: a etapa de conferir colunas pergunta por eles. */
export function obrigatoriosFaltando(tipo: TipoImportacao, mapa: Mapa): Campo[] {
  return CAMPOS[tipo].filter((c) => c.obrigatorio && !(c.chave in mapa));
}

/** Colunas com título que nenhum campo reconheceu. */
export function colunasNaoReconhecidas(cabecalho: string[], mapa: Mapa): number[] {
  const usados = new Set(Object.values(mapa));
  return cabecalho.map((c, i) => (c.trim() !== '' && !usados.has(i) ? i : -1)).filter((i) => i >= 0);
}

/** Até 3 exemplos não vazios de uma coluna, para a pergunta "Qual coluna tem…". */
export function exemplosDaColuna(linhas: string[][], coluna: number): string[] {
  const ex: string[] = [];
  for (const l of linhas) {
    const v = (l[coluna] ?? '').trim();
    if (v && !ex.includes(v)) ex.push(v);
    if (ex.length === 3) break;
  }
  return ex;
}
