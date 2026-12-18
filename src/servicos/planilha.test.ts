import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { montarXlsx, nomeDeAba, reais } from './planilha';

describe('planilha', () => {
  it('monta um xlsx com abas, números e textos escapados', () => {
    const z = unzipSync(montarXlsx([{ nome: 'Vendas', linhas: [['Cliente', 'Valor'], ['Ana & <Bia>', 12.5], [null, '=SOMA(1)']] }]));
    expect(Object.keys(z)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']));
    const folha = strFromU8(z['xl/worksheets/sheet1.xml']!);
    expect(folha).toContain('Ana &amp; &lt;Bia&gt;');
    expect(folha).toContain('<c r="B2"><v>12.5</v></c>');
    expect(folha).toContain('t="inlineStr"><is><t xml:space="preserve">=SOMA(1)');
    expect(folha).not.toContain('<f>');
  });
  it('nomes de aba válidos e sem repetição', () => {
    expect(nomeDeAba('A/B?C')).toBe('A B C');
    const z = unzipSync(montarXlsx([{ nome: 'X', linhas: [] }, { nome: 'X', linhas: [] }]));
    expect(strFromU8(z['xl/workbook.xml']!)).toContain('name="X 2"');
  });
  it('sem abas é erro; centavos viram reais', () => {
    expect(() => montarXlsx([])).toThrow('PLANILHA_VAZIA');
    expect(reais(12345)).toBe(123.45);
  });
});
