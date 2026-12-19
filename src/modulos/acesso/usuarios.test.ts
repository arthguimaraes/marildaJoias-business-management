import { describe, expect, it } from 'vitest';
import { emailDoUsuario } from './usuarios';

describe('emailDoUsuario', () => {
  it('liga o usuário da dona ao e-mail dela', () => {
    expect(emailDoUsuario('marildajoias')).toBe('arthurgm90423@hotmail.com');
  });
  it('ignora maiúsculas e espaços', () => {
    expect(emailDoUsuario('  MarildaJoias ')).toBe('arthurgm90423@hotmail.com');
  });
  it('liga admin ao e-mail do suporte', () => {
    expect(emailDoUsuario('admin')).toBe('aguimaraesm@hotmail.com');
  });
  it('aceita e-mail completo', () => {
    expect(emailDoUsuario('dona@teste.com')).toBe('dona@teste.com');
  });
  it('usuário desconhecido ou vazio não vira e-mail', () => {
    expect(emailDoUsuario('fulano')).toBeUndefined();
    expect(emailDoUsuario('   ')).toBeUndefined();
  });
});
