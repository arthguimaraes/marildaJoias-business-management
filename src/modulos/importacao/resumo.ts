import { formatarDinheiro } from '../../dominio/dinheiro';
import { formatarTelefone } from '../../dominio/telefone';
import { CAMPOS } from './leitura/colunas';
import { chaveCategoria, validarLinha } from './leitura/validar';
import type {
  DadosImportacao, Decisao, DecisaoFinal, ExistenteCliente, ExistenteProduto, LinhaImportacao, LinhaParaSalvar, Mantido,
  ProblemaImportacao, TipoImportacao,
} from './tipos';

export type Aba = 'prontos' | 'corrigir' | 'repetidos';

export interface ResumoContagem {
  prontos: number;
  corrigir: number;
  repetidos: number;
  pendentes: number;
}

const texto = (v: string | number | boolean | null | undefined): string => {
  if (v === null || v === undefined) return '';
  return typeof v === 'string' ? v.trim() : String(v);
};

/** Grupos das três abas, sem repetir linha entre elas (16.3). */
export function linhasDaAba(linhas: LinhaImportacao[], aba: Aba): LinhaImportacao[] {
  if (aba === 'corrigir') return linhas.filter((l) => l.problemas.length > 0);
  if (aba === 'repetidos') return linhas.filter((l) => l.problemas.length === 0 && l.repetido !== null);
  return linhas.filter((l) => l.problemas.length === 0 && l.repetido === null);
}

export function contarResumo(linhas: LinhaImportacao[]): ResumoContagem {
  return {
    prontos: linhasDaAba(linhas, 'prontos').length,
    corrigir: linhasDaAba(linhas, 'corrigir').length,
    repetidos: linhasDaAba(linhas, 'repetidos').length,
    pendentes: linhas.filter((l) => l.decisao === 'pendente').length,
  };
}

export function partesResumo(c: ResumoContagem): string[] {
  return [
    `${String(c.prontos)} ${c.prontos === 1 ? 'pronto' : 'prontos'}`,
    `${String(c.corrigir)} para corrigir`,
    `${String(c.repetidos)} ${c.repetidos === 1 ? 'parece repetido' : 'parecem repetidos'}`,
  ];
}

export function abaInicial(linhas: LinhaImportacao[]): Aba {
  const c = contarResumo(linhas);
  if (c.corrigir > 0) return 'corrigir';
  if (c.repetidos > 0) return 'repetidos';
  return 'prontos';
}

/**
 * DDD usado para completar telefones que vieram sem DDD, deduzido das linhas já guardadas
 * (ao retomar uma revisão depois de fechar a página a pergunta do DDD não aparece de novo).
 */
export function inferirDdd(linhas: LinhaImportacao[]): string | undefined {
  const semDdd = /^0*(\d{8,9})$/;
  for (const l of linhas) {
    for (const chave of ['telefone', 'whatsapp']) {
      const bruto = texto(l.original[chave]).replace(/\D/g, '');
      const salvo = l.dados[chave];
      if (bruto !== '' && semDdd.test(bruto) && typeof salvo === 'string') {
        const m = /^55(\d{2})\d{4,5}\d{4}$/.exec(salvo);
        if (m?.[1]) return m[1];
      }
    }
  }
  return undefined;
}

export function nomeDaLinha(linha: LinhaImportacao): string {
  return texto(linha.dados.nome) || texto(linha.original.nome) || `Linha ${String(linha.numero)}`;
}

const dinheiro = (linha: LinhaImportacao, chave: string): string => {
  const v = linha.dados[chave];
  if (typeof v === 'number') return formatarDinheiro(v);
  return texto(v) || texto(linha.original[chave]);
};

const telefone = (v: string | number | boolean | null | undefined): string => {
  const t = texto(v);
  return t ? formatarTelefone(t) : '';
};

/** Linha curta para a lista de prontos. */
export function resumoDaLinha(tipo: TipoImportacao, linha: LinhaImportacao): string {
  if (tipo === 'produtos') {
    const qtd = texto(linha.dados.quantidade) || texto(linha.original.quantidade);
    return [
      texto(linha.dados.categoria) || texto(linha.original.categoria),
      dinheiro(linha, 'preco_venda'),
      qtd ? `${qtd} ${qtd === '1' ? 'peça' : 'peças'}` : '',
      texto(linha.original.tamanho),
      texto(linha.original.codigo) ? `Cód. ${texto(linha.original.codigo)}` : '',
    ].filter(Boolean).join(' · ');
  }
  const tel = telefone(linha.dados.telefone) || texto(linha.original.telefone);
  const email = texto(linha.dados.email) || texto(linha.original.email);
  const devido = typeof linha.dados.valor_devido === 'number' ? `Já deve ${formatarDinheiro(linha.dados.valor_devido)}` : '';
  return [tel, email, devido].filter(Boolean).join(' · ');
}

export interface ValorCampo { rotulo: string; valor: string }

/** Campos da planilha para comparar lado a lado com o cadastro (etapa Repetidos). */
export function valoresDaLinha(tipo: TipoImportacao, linha: LinhaImportacao): ValorCampo[] {
  const d: DadosImportacao = linha.dados;
  if (tipo === 'produtos') {
    return [
      { rotulo: 'Nome', valor: nomeDaLinha(linha) },
      { rotulo: 'Categoria', valor: texto(d.categoria) || texto(linha.original.categoria) || '—' },
      { rotulo: 'Preço', valor: dinheiro(linha, 'preco_venda') || '—' },
      { rotulo: 'Quantidade', valor: texto(d.quantidade) || texto(linha.original.quantidade) || '—' },
      { rotulo: 'Código', valor: texto(d.codigo) || texto(linha.original.codigo) || '—' },
      { rotulo: 'Tamanho', valor: texto(d.tamanho) || texto(linha.original.tamanho) || '—' },
    ];
  }
  return [
    { rotulo: 'Nome', valor: nomeDaLinha(linha) },
    { rotulo: 'Telefone', valor: telefone(d.telefone) || texto(linha.original.telefone) || '—' },
    { rotulo: 'WhatsApp', valor: telefone(d.whatsapp) || texto(linha.original.whatsapp) || '—' },
    { rotulo: 'E-mail', valor: texto(d.email) || texto(linha.original.email) || '—' },
  ];
}

export function valoresExistentes(tipo: TipoImportacao, existente: ExistenteProduto | ExistenteCliente): ValorCampo[] {
  if (tipo === 'produtos') {
    const p = existente as ExistenteProduto;
    return [
      { rotulo: 'Nome', valor: p.nome || '—' },
      { rotulo: 'Categoria', valor: p.categoria || '—' },
      { rotulo: 'Preço', valor: formatarDinheiro(p.preco_venda) },
      { rotulo: 'Quantidade', valor: String(p.quantidade) },
      { rotulo: 'Código', valor: p.codigo || '—' },
      { rotulo: 'Tamanho', valor: p.tamanho || '—' },
    ];
  }
  const c = existente as ExistenteCliente;
  return [
    { rotulo: 'Nome', valor: c.nome || '—' },
    { rotulo: 'Telefone', valor: c.telefone ? formatarTelefone(c.telefone) : '—' },
    { rotulo: 'WhatsApp', valor: c.whatsapp ? formatarTelefone(c.whatsapp) : '—' },
    { rotulo: 'E-mail', valor: c.email || '—' },
  ];
}

export function opcoesDecisao(tipo: TipoImportacao, linha: LinhaImportacao): { valor: DecisaoFinal; rotulo: string }[] {
  const opcoes: { valor: DecisaoFinal; rotulo: string }[] = [];
  if (linha.existente) {
    if (tipo === 'produtos') opcoes.push({ valor: 'somar_estoque', rotulo: 'Somar ao estoque' });
    opcoes.push({ valor: 'atualizar', rotulo: 'Atualizar os dados' });
  }
  opcoes.push({ valor: 'criar', rotulo: tipo === 'produtos' ? 'É outra peça, criar' : 'É outra cliente, criar' });
  opcoes.push({ valor: 'ignorar', rotulo: 'Ignorar' });
  return opcoes;
}

/** Frase curta que explica por que a linha parece repetida (16.5). */
export function descricaoRepeticao(tipo: TipoImportacao, linha: LinhaImportacao): string {
  const naPlanilha = linha.repetido_linha !== null && !linha.existente;
  if (linha.repetido === 'possivel') {
    return tipo === 'produtos'
      ? 'O nome é parecido com o de um produto que já existe, com a mesma categoria e o mesmo preço.'
      : 'O nome é parecido com o de uma cliente que já existe.';
  }
  if (tipo === 'produtos') {
    if (linha.repetido === 'certo') return naPlanilha ? 'Tem o mesmo código de outra linha desta planilha.' : 'Tem o mesmo código de um produto que já existe.';
    return naPlanilha ? 'Tem o mesmo nome, categoria e tamanho de outra linha desta planilha.' : 'Tem o mesmo nome, categoria e tamanho de um produto que já existe.';
  }
  if (linha.repetido === 'certo') return 'Tem o mesmo telefone e o mesmo nome de uma cliente que já existe.';
  return linha.existente ? 'Tem o mesmo telefone de uma cliente com outro nome.' : 'Tem o mesmo telefone de outra linha desta planilha.';
}

export function categoriasFaltantes(linhas: LinhaImportacao[], existentes: string[]): { nome: string; linhas: number }[] {
  const conhecidas = new Set(existentes.map(chaveCategoria));
  const novas = new Map<string, { nome: string; linhas: number }>();
  for (const l of linhas) {
    if (l.decisao === 'ignorar') continue;
    const c = l.dados.categoria;
    if (typeof c !== 'string' || c.trim() === '') continue;
    const chave = chaveCategoria(c);
    if (conhecidas.has(chave)) continue;
    const atual = novas.get(chave);
    if (atual) atual.linhas += 1;
    else novas.set(chave, { nome: c.trim(), linhas: 1 });
  }
  return [...novas.values()];
}

export function precisaQuantidadeUm(linha: LinhaImportacao): boolean {
  return linha.problemas.some((p) => p.campo === 'quantidade') && texto(linha.original.quantidade) === '';
}

export function mapaDeCategorias(categorias: string[]): Map<string, string> {
  return new Map(categorias.map((c) => [chaveCategoria(c), c]));
}

export interface ValidacaoCorrecao {
  original: Record<string, string>;
  dados: DadosImportacao;
  problemas: ProblemaImportacao[];
}

/** Revalida uma linha corrigida na tela, com as mesmas regras da leitura (16.4). */
export function validarCorrecao(
  tipo: TipoImportacao, numero: number, original: Record<string, string>, categorias: string[], dddPadrao?: string,
): ValidacaoCorrecao {
  const r = validarLinha(tipo, numero, original, mapaDeCategorias(categorias), dddPadrao);
  return { original, dados: r.dados, problemas: r.problemas };
}

/** Aplica "Usar quantidade 1 onde está vazio" nas linhas que estão sem quantidade. */
export function aplicarQuantidadeUm(
  tipo: TipoImportacao, linhas: LinhaImportacao[], categorias: string[], dddPadrao?: string,
): { linhas: LinhaImportacao[]; alteradas: number[] } {
  const alteradas: number[] = [];
  const mapa = mapaDeCategorias(categorias);
  const novas = linhas.map((l) => {
    if (!precisaQuantidadeUm(l)) return l;
    alteradas.push(l.numero);
    const original = { ...l.original, quantidade: '1' };
    const r = validarLinha(tipo, l.numero, original, mapa, dddPadrao);
    return { ...l, original, dados: r.dados, problemas: r.problemas };
  });
  return { linhas: novas, alteradas };
}

export function quantidadeSemPreencher(linhas: LinhaImportacao[]): number {
  return linhas.filter(precisaQuantidadeUm).length;
}

export function payloadLinha(linha: LinhaImportacao): LinhaParaSalvar {
  // Sem "decisao": o banco mantém a decisão que já estava guardada.
  return { numero: linha.numero, original: linha.original, dados: linha.dados, problemas: linha.problemas };
}

export function juntarFrases(partes: string[]): string {
  if (partes.length === 0) return '';
  if (partes.length === 1) return partes[0] ?? '';
  return `${partes.slice(0, -1).join(', ')} e ${partes.at(-1) ?? ''}`;
}

const plural = (n: number, um: string, varios: string) => `${String(n)} ${n === 1 ? um : varios}`;

/** "Vou cadastrar 118 produtos e somar o estoque de 3. Nada do que já existe será apagado." */
export function fraseConfirmacao(tipo: TipoImportacao, linhas: LinhaImportacao[]): string {
  const contar = (d: Decisao) => linhas.filter((l) => l.decisao === d).length;
  const um = tipo === 'produtos' ? 'produto' : 'cliente';
  const varios = tipo === 'produtos' ? 'produtos' : 'clientes';
  const partes: string[] = [];
  const criados = contar('criar');
  if (criados > 0) partes.push(`cadastrar ${plural(criados, um, varios)}`);
  const atualizados = contar('atualizar');
  if (atualizados > 0) partes.push(`atualizar os dados de ${plural(atualizados, um, varios)}`);
  const somados = tipo === 'produtos' ? contar('somar_estoque') : 0;
  if (somados > 0) partes.push(`somar o estoque de ${plural(somados, 'produto', 'produtos')}`);
  const ignorados = contar('ignorar');
  if (ignorados > 0) partes.push(`ignorar ${plural(ignorados, 'linha', 'linhas')}`);
  if (partes.length === 0) return 'Nada para importar.';
  return `Vou ${juntarFrases(partes)}. Nada do que já existe será apagado.`;
}

/** O que ainda impede concluir a importação. Lista vazia = pode concluir. */
export function bloqueiosParaConcluir(tipo: TipoImportacao, linhas: LinhaImportacao[]): string[] {
  const ativas = linhas.filter((l) => l.decisao !== 'ignorar');
  const frases: string[] = [];
  const problemas = linhas.filter((l) => l.problemas.length > 0 && l.decisao !== 'ignorar').length;
  if (problemas > 0) {
    frases.push(`${plural(problemas, 'linha ainda tem um problema para corrigir', 'linhas ainda têm problemas para corrigir')}.`);
  }
  const pendentes = linhas.filter((l) => l.decisao === 'pendente').length;
  if (pendentes > 0) {
    frases.push(`${plural(pendentes, 'repetido ainda está sem decisão', 'repetidos ainda estão sem decisão')}.`);
  }
  if (tipo === 'produtos') {
    const semQuantidade = ativas.filter((l) => l.decisao === 'somar_estoque' && Number(l.dados.quantidade ?? 0) < 1).length;
    if (semQuantidade > 0) {
      frases.push(`${plural(semQuantidade, 'linha marcada para somar ao estoque está sem quantidade', 'linhas marcadas para somar ao estoque estão sem quantidade')}.`);
    }
  }
  if (linhas.length > 0 && ativas.length === 0) frases.push('Nada para importar: todas as linhas foram marcadas como ignorar.');
  return frases;
}

export function descreverMantido(mantido: Mantido): string {
  const inicio = `${mantido.nome} (linha ${String(mantido.linha)})`;
  switch (mantido.motivo) {
    case 'ja_vendido': return `${inicio}: já foi vendido e continua cadastrado.`;
    case 'estoque_ja_usado': return `${inicio}: o estoque já foi usado e continua cadastrado.`;
    case 'alterado_depois': return `${inicio}: os dados mudaram depois da importação e ficaram como estão.`;
    case 'saldo_ja_pago': return `${inicio}: o valor que já devia teve pagamento e continua cadastrado.`;
    case 'ja_comprou': return `${inicio}: já comprou e continua cadastrada.`;
    default: return `${inicio}: continua cadastrado.`;
  }
}

export function campoPorChave(tipo: TipoImportacao, chave: string) {
  return CAMPOS[tipo].find((c) => c.chave === chave);
}

export function linhasDesfeitas(res: { desfeitos: number }): string {
  const n = res.desfeitos;
  return n === 0 ? 'Nada foi removido.' : `${plural(n, 'item voltou', 'itens voltaram')} ao que era antes.`;
}

export function linkDoTipo(tipo: TipoImportacao): { para: string; rotulo: string } {
  return tipo === 'produtos' ? { para: '/produtos', rotulo: 'Ver produtos' } : { para: '/clientes', rotulo: 'Ver clientes' };
}

export function tituloDaRevisao(tipo: TipoImportacao): string {
  return tipo === 'produtos' ? 'Revisar planilha de produtos' : 'Revisar planilha de clientes';
}

export function nomeDoTipo(tipo: TipoImportacao): string {
  return tipo === 'produtos' ? 'produtos' : 'clientes';
}

/** Totais em frases, só do que aconteceu (etapa Resultado). */
export function frasesResultado(tipo: TipoImportacao, res: { criados: number; atualizados: number; somados: number; ignorados: number }): string[] {
  const frases: string[] = [];
  const item = tipo === 'produtos' ? ['produto', 'produtos'] : ['cliente', 'clientes'];
  if (res.criados > 0) frases.push(`${String(res.criados)} ${res.criados === 1 ? item[0] : item[1]} ${res.criados === 1 ? 'cadastrado' : 'cadastrados'}`);
  if (res.atualizados > 0) frases.push(`${String(res.atualizados)} ${res.atualizados === 1 ? `${item[0]} atualizado` : `${item[1]} atualizados`}`);
  if (res.somados > 0) frases.push(`${String(res.somados)} ${res.somados === 1 ? 'produto com estoque somado' : 'produtos com estoque somado'}`);
  if (res.ignorados > 0) frases.push(`${String(res.ignorados)} ${res.ignorados === 1 ? 'linha ignorada' : 'linhas ignoradas'}`);
  return frases;
}
