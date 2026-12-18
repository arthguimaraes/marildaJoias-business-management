import { describe, expect, it } from 'vitest';
import {
  abaInicial, aplicarQuantidadeUm, bloqueiosParaConcluir, contarResumo, descricaoRepeticao, descreverMantido,
  fraseConfirmacao, frasesResultado, inferirDdd, linkDoTipo, linhasDaAba, linhasDesfeitas, nomeDoTipo, opcoesDecisao,
  partesResumo, payloadLinha, precisaQuantidadeUm, quantidadeSemPreencher, resumoDaLinha, tituloDaRevisao,
  valoresDaLinha, valoresExistentes, validarCorrecao,
} from './resumo';
import type { ExistenteCliente, ExistenteProduto, LinhaImportacao } from './tipos';

const existenteProduto: ExistenteProduto = {
  id: 'p1', nome: 'Anel Solitário', codigo: 'AN-1', categoria: 'Anéis', preco_venda: 8990, quantidade: 2, tamanho: 'aro 16',
};

const existenteCliente: ExistenteCliente = {
  id: 'c1', nome: 'Maria Souza', telefone: '5548999990001', whatsapp: '5548999990001', email: null,
};

function linha(extra: Partial<LinhaImportacao> = {}): LinhaImportacao {
  return {
    numero: 2,
    original: { nome: 'Anel ouro', categoria: 'Anéis', preco_venda: '150,00', quantidade: '2' },
    dados: { nome: 'Anel ouro', categoria: 'Anéis', preco_venda: 15000, quantidade: 2 },
    problemas: [],
    decisao: 'criar',
    repetido: null,
    repetido_linha: null,
    existente: null,
    ...extra,
  };
}

describe('resumo da importação', () => {
  it('separa as três abas sem repetir linha e escolhe a aba inicial', () => {
    const pronta = linha({ numero: 2 });
    const comProblema = linha({ numero: 3, problemas: [{ campo: 'preco_venda', mensagem: 'Preço inválido.' }] });
    const repetida = linha({
      numero: 4, decisao: 'pendente', repetido: 'certo', existente: existenteProduto,
    });
    const possivel = linha({ numero: 5, decisao: 'criar', repetido: 'possivel' });
    const todas = [pronta, comProblema, repetida, possivel];

    expect(linhasDaAba(todas, 'prontos')).toEqual([pronta]);
    expect(linhasDaAba(todas, 'corrigir')).toEqual([comProblema]);
    expect(linhasDaAba(todas, 'repetidos')).toEqual([repetida, possivel]);

    const contagem = contarResumo(todas);
    expect(contagem).toEqual({ prontos: 1, corrigir: 1, repetidos: 2, pendentes: 1 });
    expect(partesResumo(contagem)).toEqual(['1 pronto', '1 para corrigir', '2 parecem repetidos']);
    expect(partesResumo({ prontos: 0, corrigir: 0, repetidos: 1, pendentes: 0 })[2]).toBe('1 parece repetido');

    expect(abaInicial(todas)).toBe('corrigir');
    expect(abaInicial([pronta, repetida])).toBe('repetidos');
    expect(abaInicial([pronta])).toBe('prontos');
  });

  it('monta a frase de confirmação e os bloqueios para concluir', () => {
    const linhas = [
      linha({ decisao: 'criar' }),
      linha({ numero: 3, decisao: 'criar' }),
      linha({ numero: 4, decisao: 'atualizar' }),
      linha({ numero: 5, decisao: 'somar_estoque', existente: existenteProduto }),
      linha({ numero: 6, decisao: 'ignorar' }),
    ];
    expect(fraseConfirmacao('produtos', linhas)).toBe(
      'Vou cadastrar 2 produtos, atualizar os dados de 1 produto, somar o estoque de 1 produto e ignorar 1 linha. Nada do que já existe será apagado.',
    );
    expect(fraseConfirmacao('clientes', [linha({ decisao: 'criar' })])).toBe(
      'Vou cadastrar 1 cliente. Nada do que já existe será apagado.',
    );
    expect(fraseConfirmacao('clientes', [linha({ decisao: 'atualizar' })])).toBe(
      'Vou atualizar os dados de 1 cliente. Nada do que já existe será apagado.',
    );
    expect(fraseConfirmacao('produtos', [])).toBe('Nada para importar.');
    expect(bloqueiosParaConcluir('produtos', linhas)).toEqual([]);

    const problemas = bloqueiosParaConcluir('produtos', [
      linha({ problemas: [{ campo: 'quantidade', mensagem: 'Quantidade está em branco.' }], decisao: 'criar' }),
      linha({ numero: 3, decisao: 'pendente', repetido: 'certo', existente: existenteProduto }),
      linha({ numero: 4, decisao: 'somar_estoque', existente: existenteProduto, dados: { nome: 'Anel', quantidade: 0 } }),
    ]);
    expect(problemas).toEqual([
      '1 linha ainda tem um problema para corrigir.',
      '1 repetido ainda está sem decisão.',
      '1 linha marcada para somar ao estoque está sem quantidade.',
    ]);

    expect(bloqueiosParaConcluir('produtos', [linha({ decisao: 'ignorar' })])).toEqual([
      'Nada para importar: todas as linhas foram marcadas como ignorar.',
    ]);
    // Linha ignorada com problema não bloqueia, mas se tudo for ignorado não há o que concluir.
    expect(bloqueiosParaConcluir('produtos', [
      linha({ problemas: [{ campo: 'preco_venda', mensagem: 'x' }], decisao: 'ignorar' }),
    ])).toEqual(['Nada para importar: todas as linhas foram marcadas como ignorar.']);
  });

  it('deduz o DDD de uma linha já importada', () => {
    const comDdd = linha({
      original: { ...linha().original, telefone: '98888-7777' },
      dados: { nome: 'Ana', telefone: '5511988887777' },
    });
    expect(inferirDdd([comDdd])).toBe('11');

    const semDdd = linha({
      original: { nome: 'João', telefone: '99999-0002' },
      dados: { nome: 'João', telefone: '5548999990002' },
    });
    expect(inferirDdd([semDdd])).toBe('48');

    const whatsapp = linha({
      original: { nome: 'Bia', whatsapp: '98888-7777' },
      dados: { nome: 'Bia', whatsapp: '5541988887777' },
    });
    expect(inferirDdd([whatsapp])).toBe('41');
    expect(inferirDdd([linha()])).toBeUndefined();
  });

  it('preenche quantidade 1 onde está vazio e revalida a linha', () => {
    const v = validarCorrecao('produtos', 2, {
      nome: 'Anel', categoria: 'Anéis', preco_venda: '100,00', quantidade: '',
    }, ['Anéis']);
    const pendente = linha({ original: v.original, dados: v.dados, problemas: v.problemas, decisao: 'pendente' });
    expect(pendente.problemas.map((p) => p.campo)).toEqual(['quantidade']);
    expect(precisaQuantidadeUm(pendente)).toBe(true);
    expect(quantidadeSemPreencher([pendente, linha()])).toBe(1);

    const r = aplicarQuantidadeUm('produtos', [pendente], ['Anéis']);
    expect(r.alteradas).toEqual([2]);
    expect(r.linhas[0]?.original.quantidade).toBe('1');
    expect(r.linhas[0]?.dados.quantidade).toBe(1);
    expect(r.linhas[0]?.problemas).toEqual([]);
    expect(pendente.original.quantidade).toBe('');

    const semNada = aplicarQuantidadeUm('produtos', [r.linhas[0] ?? pendente], ['Anéis']);
    expect(semNada.alteradas).toEqual([]);
    // O payload guardado não leva decisão: o banco mantém a que já estava.
    expect('decisao' in payloadLinha(pendente)).toBe(false);
  });

  it('explica repetição, opções e o que fica ao desfazer', () => {
    const repetida = linha({ repetido: 'certo', existente: existenteProduto });
    expect(opcoesDecisao('produtos', repetida).map((o) => o.rotulo)).toEqual([
      'Somar ao estoque', 'Atualizar os dados', 'É outra peça, criar', 'Ignorar',
    ]);
    expect(opcoesDecisao('clientes', linha({ repetido: 'certo', existente: existenteCliente })).map((o) => o.rotulo)).toEqual([
      'Atualizar os dados', 'É outra cliente, criar', 'Ignorar',
    ]);
    expect(opcoesDecisao('produtos', linha()).map((o) => o.rotulo)).toEqual(['É outra peça, criar', 'Ignorar']);

    expect(descricaoRepeticao('produtos', repetida)).toBe('Tem o mesmo código de um produto que já existe.');
    expect(descricaoRepeticao('produtos', linha({ repetido: 'certo', repetido_linha: 2 }))).toBe(
      'Tem o mesmo código de outra linha desta planilha.',
    );
    expect(descricaoRepeticao('produtos', linha({ repetido: 'provavel', existente: existenteProduto }))).toBe(
      'Tem o mesmo nome, categoria e tamanho de um produto que já existe.',
    );
    expect(descricaoRepeticao('produtos', linha({ repetido: 'possivel', existente: existenteProduto }))).toBe(
      'O nome é parecido com o de um produto que já existe, com a mesma categoria e o mesmo preço.',
    );
    expect(descricaoRepeticao('clientes', linha({ repetido: 'certo', existente: existenteCliente }))).toBe(
      'Tem o mesmo telefone e o mesmo nome de uma cliente que já existe.',
    );
    expect(descricaoRepeticao('clientes', linha({ repetido: 'provavel', existente: existenteCliente }))).toBe(
      'Tem o mesmo telefone de uma cliente com outro nome.',
    );
    expect(descricaoRepeticao('clientes', linha({ repetido: 'provavel', repetido_linha: 3 }))).toBe(
      'Tem o mesmo telefone de outra linha desta planilha.',
    );
    expect(descricaoRepeticao('clientes', linha({ repetido: 'possivel', existente: existenteCliente }))).toBe(
      'O nome é parecido com o de uma cliente que já existe.',
    );

    expect(descreverMantido({ linha: 2, nome: 'Anel', motivo: 'ja_vendido' })).toBe(
      'Anel (linha 2): já foi vendido e continua cadastrado.',
    );
    expect(descreverMantido({ linha: 3, nome: 'Brinco', motivo: 'estoque_ja_usado' })).toContain('o estoque já foi usado');
    expect(descreverMantido({ linha: 4, nome: 'Colar', motivo: 'alterado_depois' })).toContain('os dados mudaram depois');
    expect(descreverMantido({ linha: 5, nome: 'Maria', motivo: 'saldo_ja_pago' })).toContain('teve pagamento');
    expect(descreverMantido({ linha: 6, nome: 'Ana', motivo: 'ja_comprou' })).toContain('já comprou');
    expect(descreverMantido({ linha: 7, nome: 'Bia', motivo: 'outro' })).toBe('Bia (linha 7): continua cadastrado.');

    expect(frasesResultado('produtos', { criados: 2, atualizados: 1, somados: 1, ignorados: 3 })).toEqual([
      '2 produtos cadastrados', '1 produto atualizado', '1 produto com estoque somado', '3 linhas ignoradas',
    ]);
    expect(frasesResultado('clientes', { criados: 1, atualizados: 0, somados: 0, ignorados: 1 })).toEqual([
      '1 cliente cadastrado', '1 linha ignorada',
    ]);
    expect(frasesResultado('produtos', { criados: 0, atualizados: 2, somados: 2, ignorados: 0 })).toEqual([
      '2 produtos atualizados', '2 produtos com estoque somado',
    ]);
    expect(linhasDesfeitas({ desfeitos: 1 })).toBe('1 item voltou ao que era antes.');
    expect(linhasDesfeitas({ desfeitos: 3 })).toBe('3 itens voltaram ao que era antes.');
    expect(linhasDesfeitas({ desfeitos: 0 })).toBe('Nada foi removido.');
    expect(linkDoTipo('produtos')).toEqual({ para: '/produtos', rotulo: 'Ver produtos' });
    expect(linkDoTipo('clientes')).toEqual({ para: '/clientes', rotulo: 'Ver clientes' });
    expect(tituloDaRevisao('produtos')).toBe('Revisar planilha de produtos');
    expect(tituloDaRevisao('clientes')).toBe('Revisar planilha de clientes');
    expect(nomeDoTipo('produtos')).toBe('produtos');
    expect(nomeDoTipo('clientes')).toBe('clientes');
  });

  it('resume a linha e monta os lados da comparação de repetidos', () => {
    expect(resumoDaLinha('produtos', linha({
      original: { ...linha().original, tamanho: 'aro 16', codigo: 'AN-1' },
    }))).toBe('Anéis · R$ 150,00 · 2 peças · aro 16 · Cód. AN-1');
    expect(resumoDaLinha('produtos', linha({ dados: { nome: 'Anel', quantidade: 1 }, original: { nome: 'Anel', categoria: 'Anéis', quantidade: '1' } })))
      .toContain('1 peça');

    const cliente = linha({
      original: { nome: 'Maria Souza', telefone: '(48) 99999-0001', email: 'maria@email.com' },
      dados: { nome: 'Maria Souza', telefone: '5548999990001', email: 'maria@email.com', valor_devido: 5000 },
    });
    expect(resumoDaLinha('clientes', cliente)).toBe('(48) 99999-0001 · maria@email.com · Já deve R$ 50,00');
    expect(valoresDaLinha('clientes', cliente).find((v) => v.rotulo === 'Telefone')?.valor).toBe('(48) 99999-0001');
    expect(valoresDaLinha('produtos', linha()).find((v) => v.rotulo === 'Categoria')?.valor).toBe('Anéis');
    expect(valoresExistentes('produtos', existenteProduto).find((v) => v.rotulo === 'Preço')?.valor).toBe('R$ 89,90');
    expect(valoresExistentes('produtos', existenteProduto).find((v) => v.rotulo === 'Quantidade')?.valor).toBe('2');
    expect(valoresExistentes('clientes', existenteCliente).find((v) => v.rotulo === 'Telefone')?.valor).toBe('(48) 99999-0001');
    expect(valoresExistentes('clientes', { ...existenteCliente, email: null }).find((v) => v.rotulo === 'E-mail')?.valor).toBe('—');
  });
});
