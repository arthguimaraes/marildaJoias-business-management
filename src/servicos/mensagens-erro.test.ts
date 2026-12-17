import { describe, expect, it } from 'vitest';
import { ErroApp, codigoDoErro, mensagemDeErro } from './mensagens-erro';

describe('mensagens de erro (11.4 item 7, 5.2)', () => {
  it('traduz códigos conhecidos', () => {
    expect(mensagemDeErro('SEM_PERMISSAO')).toBe('Esta parte é só para o suporte.');
  });
  it('código desconhecido vira mensagem genérica, sem mostrar o código', () => {
    expect(mensagemDeErro('XPTO_QUALQUER')).not.toContain('XPTO');
    expect(mensagemDeErro('XPTO_QUALQUER', 'ler')).toContain('Não consegui carregar');
  });
  it('extrai o código do banco', () => {
    expect(codigoDoErro({ message: 'SEM_ACESSO' })).toBe('SEM_ACESSO');
    expect(codigoDoErro(new Error('ERROR: VENDA_PARCELAS_DIVERGENTES (P0001)'))).toBe('VENDA_PARCELAS_DIVERGENTES');
    expect(codigoDoErro(new ErroApp('LOGIN_INVALIDO'))).toBe('LOGIN_INVALIDO');
    expect(codigoDoErro(new TypeError('Failed to fetch'))).toBe('SEM_CONEXAO');
    expect(codigoDoErro('nada')).toBe('DESCONHECIDO');
  });
});
