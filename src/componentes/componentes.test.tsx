import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { useState } from 'react';
import { falhasDeAcessibilidade } from '../../testes/axe';
import {
  Aviso, BarraSimples, Botao, BuscaComLista, CampoData, CampoDinheiro, CampoQuantidade, CampoTelefone, CampoTexto,
  CartaoValor, Confirmacao, Escolha, Esqueleto, EstadoErro, EstadoVazio, ItemDeLista, Pagina, Situacao,
} from './index';

function DinheiroControlado({ aoMudar }: { aoMudar: (v: number | null) => void }) {
  const [v, setV] = useState<number | null>(null);
  return <CampoDinheiro rotulo="Preço de venda" valor={v} aoMudar={(n) => { setV(n); aoMudar(n); }} />;
}

describe('acessibilidade de todos os componentes (axe)', () => {
  it('nenhuma falha WCAG 2.2 AA', async () => {
    const { container } = render(
      <MemoryRouter>
        <Pagina titulo="Teste" voltar rodape={<Botao variante="principal">Salvar produto</Botao>}>
          <CampoTexto rotulo="Nome" ajuda="Exemplo: Anel Solitário" />
          <CampoTexto rotulo="Observações" opcional erro="Texto longo demais." />
          <CampoDinheiro rotulo="Preço de venda" valor={15000} aoMudar={() => undefined} />
          <CampoQuantidade rotulo="Quantidade" valor={1} aoMudar={() => undefined} />
          <CampoData rotulo="Data da venda" valor="2026-12-17" hoje="2026-12-17" aoMudar={() => undefined} />
          <CampoTelefone rotulo="Telefone" valor="5548999991234" aoMudar={() => undefined} />
          <Escolha rotulo="Categoria" opcoes={[{ valor: 'aneis', rotulo: 'Anéis' }, { valor: 'brincos', rotulo: 'Brincos' }]} valor="aneis" aoMudar={() => undefined} />
          <BuscaComLista rotulo="Buscar peça" buscar={() => Promise.resolve([])} chave={(x: string) => x} desenhar={(x) => x} aoEscolher={() => undefined} />
          <ul><ItemDeLista titulo="Anel" detalhe="Anéis · aro 16" lateral="R$ 300,00" para="/produtos/1" /></ul>
          <CartaoValor titulo="Vendido hoje" valor={48000} legenda="3 vendas" para="/vendas" />
          <Situacao texto="Paga" tom="sucesso" />
          <Aviso acao={{ rotulo: 'Desfazer', aoClicar: () => undefined }} aoFechar={() => undefined}>Venda salva</Aviso>
          <EstadoVazio mensagem="Você ainda não tem produtos." acoes={<Botao>Cadastrar o primeiro</Botao>} />
          <EstadoErro mensagem="Não consegui carregar agora." aoTentarDeNovo={() => undefined} />
          <BarraSimples rotulo="Anéis" valor={5} maximo={10} textoValor="5 peças" />
        </Pagina>
      </MemoryRouter>,
    );
    expect(await falhasDeAcessibilidade(container)).toEqual([]);
  });
});

describe('Botao', () => {
  it('ocupado troca o texto e não aceita segundo toque (18.4)', async () => {
    const clique = vi.fn();
    render(<Botao ocupado onClick={clique}>Salvar produto</Botao>);
    const b = screen.getByRole('button', { name: 'Salvando…' });
    await userEvent.click(b);
    expect(clique).not.toHaveBeenCalled();
    expect(b).toHaveProperty('ariaBusy', 'true');
  });
  it('funciona pelo teclado', async () => {
    const clique = vi.fn();
    render(<Botao onClick={clique}>Salvar produto</Botao>);
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(clique).toHaveBeenCalledOnce();
  });
});

describe('CampoDinheiro (5.4)', () => {
  it.each([['150', 'R$ 150,00', 15000], ['150,9', 'R$ 150,90', 15090], ['1.250,00', 'R$ 1.250,00', 125000]])('%s vira %s ao sair', async (digitado, mostrado, centavos) => {
    const mudou = vi.fn();
    render(<DinheiroControlado aoMudar={mudou} />);
    const campo = screen.getByLabelText('Preço de venda');
    await userEvent.type(campo, digitado);
    await userEvent.tab();
    expect(campo).toHaveProperty('value', mostrado);
    expect(mudou).toHaveBeenLastCalledWith(centavos);
  });
  it('texto explica o erro sem culpar (5.2)', async () => {
    render(<DinheiroControlado aoMudar={() => undefined} />);
    await userEvent.type(screen.getByLabelText('Preço de venda'), 'abc');
    await userEvent.tab();
    expect(screen.getByText('Escreva o preço só com números. Exemplo: 150 ou 150,90')).toBeTruthy();
    expect(screen.getByLabelText('Preço de venda').getAttribute('aria-invalid')).toBe('true');
  });
  it('1.250 pede conferência', async () => {
    render(<DinheiroControlado aoMudar={() => undefined} />);
    await userEvent.type(screen.getByLabelText('Preço de venda'), '1.250');
    await userEvent.tab();
    expect(screen.getByText('Confira: entendi R$ 1.250,00.')).toBeTruthy();
  });
});

describe('CampoQuantidade', () => {
  it('botões − e + com rótulo acessível e limite mínimo', async () => {
    function Q() { const [n, setN] = useState(1); return <CampoQuantidade rotulo="Quantidade" valor={n} aoMudar={setN} minimo={0} />; }
    render(<Q />);
    await userEvent.click(screen.getByRole('button', { name: 'Aumentar quantidade' }));
    expect(screen.getByLabelText('Quantidade')).toHaveProperty('value', '2');
    await userEvent.click(screen.getByRole('button', { name: 'Diminuir quantidade' }));
    await userEvent.click(screen.getByRole('button', { name: 'Diminuir quantidade' }));
    expect(screen.getByLabelText('Quantidade')).toHaveProperty('value', '0');
    expect(screen.getByRole('button', { name: 'Diminuir quantidade' })).toHaveProperty('disabled', true);
  });
});

describe('CampoData', () => {
  it('atalhos Hoje e Ontem, e aviso quando não é hoje', async () => {
    function D() { const [d, setD] = useState('2026-12-17'); return <CampoData rotulo="Data" valor={d} hoje="2026-12-17" aoMudar={setD} />; }
    render(<D />);
    expect(screen.queryByText('Atenção: esta data não é hoje.')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Ontem' }));
    expect(screen.getByLabelText('Data')).toHaveProperty('value', '2026-12-16');
    expect(screen.getByText('Atenção: esta data não é hoje.')).toBeTruthy();
    expect(screen.getByLabelText('Data').getAttribute('max')).toBe('2026-12-17');
  });
});

describe('CampoTelefone', () => {
  it('normaliza ao sair e pede DDD quando falta', async () => {
    const mudou = vi.fn();
    render(<CampoTelefone rotulo="Telefone" valor={null} aoMudar={mudou} />);
    const campo = screen.getByLabelText('Telefone');
    await userEvent.type(campo, '48999991234');
    await userEvent.tab();
    expect(campo).toHaveProperty('value', '(48) 99999-1234');
    expect(mudou).toHaveBeenLastCalledWith('5548999991234');
    await userEvent.clear(campo);
    await userEvent.type(campo, '99999-1234');
    await userEvent.tab();
    expect(screen.getByText('Falta o DDD. Exemplo: (48) 99999-1234')).toBeTruthy();
  });
});

describe('Escolha', () => {
  it('marca a opção com palavra e estado, não só cor', async () => {
    function E() { const [v, setV] = useState<'a' | 'b' | null>(null); return <Escolha rotulo="Forma" opcoes={[{ valor: 'a', rotulo: 'PIX' }, { valor: 'b', rotulo: 'Dinheiro' }]} valor={v} aoMudar={setV} />; }
    render(<E />);
    await userEvent.click(screen.getByRole('radio', { name: 'PIX' }));
    expect(screen.getByRole('radio', { name: 'PIX' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('BuscaComLista (18.4)', () => {
  it('espera 2 letras e 200 ms, e cancela a busca anterior', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const sinais: AbortSignal[] = [];
    const buscar = vi.fn((t: string, s: AbortSignal) => { sinais.push(s); return Promise.resolve([`${t}-1`]); });
    const escolher = vi.fn();
    render(<BuscaComLista rotulo="Buscar peça" buscar={buscar} chave={(x: string) => x} desenhar={(x) => x} aoEscolher={escolher} />);
    const campo = screen.getByLabelText('Buscar peça');
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await u.type(campo, 'a');
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(buscar).not.toHaveBeenCalled();
    await u.type(campo, 'n');
    await act(() => vi.advanceTimersByTimeAsync(100));
    await u.type(campo, 'e');
    await act(() => vi.advanceTimersByTimeAsync(250));
    expect(buscar).toHaveBeenCalledOnce();
    expect(buscar).toHaveBeenLastCalledWith('ane', expect.any(AbortSignal));
    await u.click(await screen.findByRole('button', { name: 'ane-1' }));
    expect(escolher).toHaveBeenCalledWith('ane-1');
    await u.type(campo, 'l');
    await act(() => vi.advanceTimersByTimeAsync(250));
    expect(sinais[0]?.aborted).toBe(true);
    vi.useRealTimers();
  });
  it('mostra erro em frase quando a busca falha', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<BuscaComLista rotulo="Buscar" espera={0} buscar={() => Promise.reject(new TypeError('Failed to fetch'))} chave={(x: string) => x} desenhar={(x) => x} aoEscolher={() => undefined} />);
    await userEvent.type(screen.getByLabelText('Buscar'), 'an');
    expect(await screen.findByText('Não consegui buscar agora. Confira a internet e tente de novo.')).toBeTruthy();
  });
});

describe('CartaoValor', () => {
  it('"Esconder valores" troca o número por •••', () => {
    render(<MemoryRouter><CartaoValor titulo="Vendido hoje" valor={48000} esconder /></MemoryRouter>);
    expect(screen.getByText('•••')).toBeTruthy();
    expect(screen.queryByText('R$ 480,00')).toBeNull();
  });
});

describe('Confirmacao (5.2)', () => {
  it('botões repetem a ação e Esc volta', async () => {
    const voltar = vi.fn();
    const confirmar = vi.fn();
    render(<Confirmacao aberta titulo="Cancelar a venda nº 128?" textoConfirmar="Cancelar esta venda" textoVoltar="Não, manter a venda" aoConfirmar={confirmar} aoVoltar={voltar} perigo />);
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar esta venda' }));
    expect(confirmar).toHaveBeenCalledOnce();
    const dialogo = screen.getByRole('dialog');
    dialogo.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(voltar).toHaveBeenCalledOnce();
  });
});

describe('Aviso (5.1)', () => {
  it('com ação fica pelo menos 10 s e pausa com o mouse em cima', async () => {
    vi.useFakeTimers();
    const fechar = vi.fn();
    render(<Aviso acao={{ rotulo: 'Desfazer', aoClicar: () => undefined }} aoFechar={fechar} duracao={3000}>Venda salva</Aviso>);
    await act(() => vi.advanceTimersByTimeAsync(9000));
    expect(fechar).not.toHaveBeenCalled();
    act(() => { screen.getByRole('status').dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(fechar).not.toHaveBeenCalled();
    act(() => { screen.getByRole('status').dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); });
    await act(() => vi.advanceTimersByTimeAsync(1100));
    expect(fechar).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});

describe('Esqueleto (18.4)', () => {
  it('nada até 300 ms, blocos depois, frase após 5 s', async () => {
    vi.useFakeTimers();
    render(<Esqueleto />);
    expect(screen.queryByLabelText('Carregando')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(301));
    expect(screen.getByLabelText('Carregando')).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByText('Está demorando mais que o normal.')).toBeTruthy();
    vi.useRealTimers();
  });
});
