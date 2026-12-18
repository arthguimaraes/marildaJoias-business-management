import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { gerarModelo } from './modelo';
import { lerXlsx, ErroLeitura, indiceColuna, serialParaData, decodificarXml } from './xlsx';
import { lerCsv, detectarSeparador, decodificarTexto } from './csv';
import { lerArquivo } from './arquivo';
import { reconhecerColunas, obrigatoriosFaltando, colunasNaoReconhecidas, exemplosDaColuna } from './colunas';
import { validarTabela, validarLinha, chaveCategoria, categoriasNovas, limparTexto, precisaDdd } from './validar';

const OLE = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
const codigo = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof ErroLeitura ? e.codigo : 'outro';
  }
  return 'sem erro';
};
const prod = (o: Record<string, string>) =>
  validarLinha('produtos', 2, { nome: 'Anel', categoria: 'Anel', preco_venda: '10', quantidade: '1', ...o });
const cli = (o: Record<string, string>) => validarLinha('clientes', 2, { nome: 'Ana', ...o }, new Map(), '48');

describe('modelo e xlsx', () => {
  it('o modelo de produtos é lido de volta com cabeçalho e exemplo', () => {
    const t = lerXlsx(gerarModelo('produtos'));
    expect(t[0]?.[0]).toMatch(/Nome/);
    expect(t[1]?.[0]).toMatch(/EXEMPLO/);
  });
  it('o modelo de clientes reconhece todas as colunas', () => {
    const t = lerXlsx(gerarModelo('clientes'));
    const mapa = reconhecerColunas('clientes', t[0] ?? []);
    expect(obrigatoriosFaltando('clientes', mapa)).toEqual([]);
    expect(colunasNaoReconhecidas(t[0] ?? [], mapa)).toEqual([]);
  });
  it('a linha de exemplo do modelo é ignorada', () => {
    const t = lerXlsx(gerarModelo('produtos'));
    expect(validarTabela('produtos', t, reconhecerColunas('produtos', t[0] ?? []))).toEqual([]);
  });
  it('lê strings compartilhadas e números', () => {
    const z = zipSync({
      'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="A" r:id="rId1"/></sheets></workbook>'),
      'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
      'xl/sharedStrings.xml': strToU8('<sst><si><t>Nome</t></si><si><t>Brinco &amp; cia</t></si></sst>'),
      'xl/worksheets/sheet1.xml': strToU8(
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><v>12.5</v></c></row></sheetData></worksheet>',
      ),
    });
    const t = lerXlsx(z);
    expect(t[1]?.[0]).toBe('Brinco & cia');
    expect(t[1]?.[2]).toBe('12,5');
  });
  it('arquivo que não é zip é recusado', () => { expect(codigo(() => lerXlsx(strToU8('abc')))).toBe('FORMATO_DESCONHECIDO'); });
  it('xlsx com senha (OLE) é avisado', () => { expect(codigo(() => lerXlsx(OLE))).toBe('COM_SENHA'); });
  it('converte letras de coluna e datas do Excel', () => {
    expect(indiceColuna('A1')).toBe(0);
    expect(indiceColuna('AB7')).toBe(27);
    expect(serialParaData(45000)).toBe('15/03/2023');
    expect(decodificarXml('&lt;a&gt;&#65;')).toBe('<a>A');
  });
});

describe('csv', () => {
  it('detecta ponto e vírgula, vírgula e tab', () => {
    expect(detectarSeparador('a;b;c\n1;2;3')).toBe(';');
    expect(detectarSeparador('a,b,c\n1,2,3')).toBe(',');
    expect(detectarSeparador('a\tb\n1\t2')).toBe('\t');
  });
  it('lê UTF-8 com BOM e aspas', () => {
    const t = lerCsv(strToU8('\ufeffNome;Preço\n"Anel; ouro";"1,50"\n'));
    expect(t).toEqual([['Nome', 'Preço'], ['Anel; ouro', '1,50']]);
  });
  it('lê windows-1252', () => {
    const b = new Uint8Array([0x63, 0x6f, 0x72, 0x61, 0xe7, 0xe3, 0x6f]);
    expect(decodificarTexto(b)).toBe('coração');
  });
  it('arquivo vazio avisa', () => { expect(codigo(() => lerCsv(new Uint8Array()))).toBe('VAZIO'); });
});

describe('lerArquivo', () => {
  it('.xls antigo pede para salvar como xlsx', () => { expect(codigo(() => lerArquivo('a.xls', OLE))).toBe('XLS_ANTIGO'); });
  it('.xlsx com senha', () => { expect(codigo(() => lerArquivo('a.xlsx', OLE))).toBe('COM_SENHA'); });
  it('extensão estranha', () => { expect(codigo(() => lerArquivo('a.pdf', OLE))).toBe('FORMATO_DESCONHECIDO'); });
  it('csv pela extensão', () => { expect(lerArquivo('A.CSV', strToU8('x;y'))).toEqual([['x', 'y']]); });
});

describe('colunas', () => {
  it('reconhece sinônimos e ignora asterisco e acento', () => {
    const m = reconhecerColunas('produtos', ['Produto', 'categoria*', 'Preço de venda', 'Qtd', 'xyz']);
    expect(m.nome).toBe(0);
    expect(m.categoria).toBe(1);
    expect(m.preco_venda).toBe(2);
    expect(m.quantidade).toBe(3);
    expect(colunasNaoReconhecidas(['Produto', 'categoria*', 'Preço de venda', 'Qtd', 'xyz'], m)).toEqual([4]);
  });
  it('lista obrigatórios faltando', () => {
    expect(obrigatoriosFaltando('produtos', { nome: 0 }).map((c) => c.chave)).toEqual(['categoria', 'preco_venda', 'quantidade']);
  });
  it('mostra até 3 exemplos não vazios', () => {
    expect(exemplosDaColuna([['a'], [''], ['b'], ['c'], ['d']], 0)).toEqual(['a', 'b', 'c']);
  });
});

describe('validação de produtos', () => {
  it('linha certa não tem problema e guarda centavos', () => {
    const l = prod({ preco_venda: 'R$ 1.234,50' });
    expect(l.problemas).toEqual([]);
    expect(l.dados.preco_venda).toBe(123450);
  });
  it('obrigatório em branco', () => { expect(prod({ nome: '' }).problemas[0]?.mensagem).toMatch(/em branco/); });
  it('nome curto', () => { expect(prod({ nome: 'A' }).problemas[0]?.mensagem).toBe('Nome muito curto.'); });
  it('preço zerado', () => { expect(prod({ preco_venda: '0' }).problemas[0]?.mensagem).toMatch(/zerado/); });
  it('preço negativo', () => { expect(prod({ preco_venda: '-5' }).problemas).toHaveLength(1); });
  it('quantidade quebrada ou negativa', () => {
    expect(prod({ quantidade: '1,5' }).problemas).toHaveLength(1);
    expect(prod({ quantidade: '-1' }).problemas).toHaveLength(1);
    expect(prod({ quantidade: '3,00' }).dados.quantidade).toBe(3);
  });
  it('código passa do limite', () => { expect(prod({ codigo: 'x'.repeat(31) }).problemas[0]?.mensagem).toMatch(/passa de 30/); });
  it('categoria existente é reaproveitada pelo singular', () => {
    const l = validarLinha('produtos', 2, { nome: 'Anel', categoria: 'aneis', preco_venda: '1', quantidade: '1' }, new Map([['anel', 'Anel']]));
    expect(l.dados.categoria).toBe('Anel');
  });
});

describe('validação de clientes', () => {
  it('telefone sem DDD usa o DDD escolhido', () => { expect(cli({ telefone: '99933-0538' }).dados.telefone).toBeTruthy(); });
  it('telefone em notação científica', () => { expect(cli({ telefone: '4,8999E+10' }).problemas).toHaveLength(1); });
  it('e-mail inválido', () => { expect(cli({ email: 'ana@' }).problemas[0]?.mensagem).toMatch(/E-mail/); });
  it('aniversário vira dia e mês', () => {
    const l = cli({ aniversario: '15/03' });
    expect([l.dados.aniversario_dia, l.dados.aniversario_mes, l.dados.aniversario_ano]).toEqual([15, 3, null]);
  });
  it('vencimento precisa de ano e de valor', () => {
    expect(cli({ vencimento: '10/01', valor_devido: '5' }).problemas).toHaveLength(1);
    expect(cli({ vencimento: '10/01/2027' }).problemas[0]?.mensagem).toMatch(/em branco/);
    expect(cli({ vencimento: '10/01/2027', valor_devido: '5' }).dados.vencimento).toBe('2027-01-10');
  });
});

describe('tabela', () => {
  const cab = ['Nome', 'Categoria', 'Preço de venda', 'Quantidade'];
  it('pula linhas vazias e numera pela planilha', () => {
    const t = [cab, ['Anel', 'Anel', '1', '1'], ['', '', '', ''], ['Brinco', 'Brinco', '2', '2']];
    const l = validarTabela('produtos', t, reconhecerColunas('produtos', cab));
    expect(l.map((x) => x.numero)).toEqual([2, 4]);
  });
  it('mais de 2.000 linhas é grande demais', () => {
    const t = [cab, ...Array.from({ length: 2001 }, () => ['Anel', 'Anel', '1', '1'])];
    expect(codigo(() => validarTabela('produtos', t, reconhecerColunas('produtos', cab)))).toBe('MUITO_GRANDE');
  });
  it('pergunta DDD só quando há telefone sem DDD', () => {
    const c = ['Nome', 'Telefone'];
    expect(precisaDdd('clientes', [c, ['Ana', '99933-0538']], reconhecerColunas('clientes', c))).toBe(true);
    expect(precisaDdd('clientes', [c, ['Ana', '(48) 99933-0538']], reconhecerColunas('clientes', c))).toBe(false);
  });
});

describe('categorias e limpeza', () => {
  it('singular sem acento', () => {
    expect(chaveCategoria('Anéis')).toBe('anel');
    expect(chaveCategoria('Óculos')).toBe(chaveCategoria('oculos'));
    expect(chaveCategoria('Colares')).toBe('colar');
  });
  it('lista só categorias novas, sem repetir', () => {
    const t = [['Nome', 'Categoria', 'Preço', 'Quantidade'], ['A1', 'Anéis', '1', '1'], ['A2', 'Pulseiras', '1', '1'], ['A3', 'pulseira', '1', '1']];
    const l = validarTabela('produtos', t, reconhecerColunas('produtos', t[0] ?? []));
    expect(categoriasNovas(l, ['Anel'])).toEqual(['Pulseiras']);
  });
  it('limpa invisíveis e espaços', () => { expect(limparTexto('\u200b  Ana\u00a0 Maria ')).toBe('Ana Maria'); });
});
