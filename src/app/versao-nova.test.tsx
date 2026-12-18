import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {}, banco: {} }));
vi.mock('../servicos/ambiente', () => ({ ambiente: { nomeLoja: 'Loja', versao: 'teste', telefoneSuporte: '' } }));

import { useVersaoNova } from './Moldura';
import { anunciarVersaoNova } from '../servicos/aplicativo';
import { marcarFormularioAlterado } from '../servicos/formulario-alterado';

describe('aviso de versão nova (23.6)', () => {
  it('só aparece quando não há formulário com algo por salvar', () => {
    const { result } = renderHook(() => useVersaoNova());
    expect(result.current).toBe(false);
    let soltar: () => void = () => { /* substituída abaixo */ };
    act(() => { soltar = marcarFormularioAlterado(); });
    act(() => { anunciarVersaoNova({} as ServiceWorker); });
    expect(result.current).toBe(false);
    act(() => { soltar(); });
    expect(result.current).toBe(true);
    act(() => { anunciarVersaoNova(null); });
    expect(result.current).toBe(false);
  });
});
