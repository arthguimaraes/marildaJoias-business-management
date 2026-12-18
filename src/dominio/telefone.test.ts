import { describe, expect, it } from 'vitest';
import { formatarTelefone, normalizarTelefone } from './telefone';

describe('normalizarTelefone (16.4)', () => {
  it.each([
    ['(48) 99999-1234', '5548999991234'],
    ['48999991234', '5548999991234'],
    ['+55 48 99999-1234', '5548999991234'],
    ['55 48 3622-1234', '554836221234'],
    ['048 99999-1234', '5548999991234'],
    ['4836221234', '554836221234'],
  ])('%s → %s', (texto, valor) => {
    expect(normalizarTelefone(texto)).toEqual({ ok: true, valor });
  });

  it('sem DDD usa o DDD informado', () => {
    expect(normalizarTelefone('99999-1234', '48')).toEqual({ ok: true, valor: '5548999991234' });
  });
  it('sem DDD e sem padrão pede o DDD', () => {
    expect(normalizarTelefone('99999-1234')).toEqual({ ok: false, motivo: 'SEM_DDD' });
  });
  it('recusa notação científica do Excel', () => {
    expect(normalizarTelefone('5,5E+12')).toEqual({ ok: false, motivo: 'NOTACAO_CIENTIFICA' });
    expect(normalizarTelefone('5.54899E+12')).toEqual({ ok: false, motivo: 'NOTACAO_CIENTIFICA' });
  });
  it.each(['', 'abc', '123', '1234567890123456'])('%j é inválido', (t) => {
    expect(normalizarTelefone(t).ok).toBe(false);
  });
  it('vazio é VAZIO', () => {
    expect(normalizarTelefone('  ')).toEqual({ ok: false, motivo: 'VAZIO' });
  });
  it('recusa DDD que não existe', () => {
    expect(normalizarTelefone('(10) 99999-1234')).toEqual({ ok: false, motivo: 'INVALIDO' });
  });
});

describe('formatarTelefone', () => {
  it.each([
    ['5548999991234', '(48) 99999-1234'],
    ['554836221234', '(48) 3622-1234'],
    ['999', '999'],
  ])('%s → %s', (v, t) => {
    expect(formatarTelefone(v)).toBe(t);
  });
});

describe('casos de borda do telefone', () => {
  it('0 + DDD + fixo', () => {
    expect(normalizarTelefone('048 3622-1234')).toEqual({ ok: true, valor: '554836221234' });
  });
  it('celular de 9 dígitos que não começa com 9 é inválido', () => {
    expect(normalizarTelefone('(48) 89999-1234')).toEqual({ ok: false, motivo: 'INVALIDO' });
  });
  it('DDD de um dígito de faixa (53 a 55) é reconhecido', () => {
    expect(normalizarTelefone('(54) 99999-1234')).toEqual({ ok: true, valor: '5554999991234' });
  });
});
