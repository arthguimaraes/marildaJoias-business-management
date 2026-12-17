import { useState } from 'react';
import { Link } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { Confirmacao } from '../../componentes/Confirmacao';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Escolha } from '../../componentes/Escolha';
import { Icone } from '../../componentes/Icone';
import { Pagina } from '../../componentes/Pagina';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { definirTamanhoTexto, useTamanhoTexto, type TamanhoTexto } from '../../servicos/preferencias';
import { usePerfil, useSessao } from '../../servicos/sessao';
import { baixarMeusDados } from './meus-dados';

const TAMANHOS = [
  { valor: 'normal', rotulo: 'Normal' },
  { valor: 'grande', rotulo: 'Grande' },
  { valor: 'muito-grande', rotulo: 'Muito grande' },
] as const satisfies readonly { valor: TamanhoTexto; rotulo: string }[];

export function Ajustes() {
  const perfil = usePerfil();
  const { sair } = useSessao();
  const tamanho = useTamanhoTexto();
  const [confirmarTodos, setConfirmarTodos] = useState(false);
  const [ocupado, setOcupado] = useState<'sair' | 'todos' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);
  const [erroDados, setErroDados] = useState<string | null>(null);

  async function baixarDados() {
    setBaixando(true);
    setErroDados(null);
    try {
      await baixarMeusDados();
    } catch (e) {
      setErroDados(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setBaixando(false);
    }
  }

  async function executarSaida(todos: boolean) {
    setOcupado(todos ? 'todos' : 'sair');
    setErro(null);
    try {
      await sair(todos);
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
      setOcupado(null);
      setConfirmarTodos(false);
    }
  }

  return (
    <Pagina titulo="Ajustes">
      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Cadastros</h2>
        <div className="flex flex-wrap gap-3">
          <Link to="/ajustes/loja" className="botao-link" data-tour="ajustes-loja">Loja</Link>
          <Link to="/ajustes/categorias" className="botao-link" data-tour="ajustes-categorias">Categorias</Link>
          <Link to="/ajustes/formas" className="botao-link" data-tour="ajustes-formas">Formas de pagamento</Link>
          <Link to="/ajustes/fornecedores" className="botao-link" data-tour="ajustes-fornecedores">Fornecedores</Link>
          <Link to="/ajustes/copia" className="botao-link" data-tour="ajustes-copia">Cópia de segurança</Link>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Meus dados</h2>
        <p className="m-0 text-texto-2">Uma planilha do Excel com clientes, produtos, vendas e valores a receber.</p>
        <div>
          <Botao tour="ajustes-baixar-dados" ocupado={baixando} textoOcupado="Preparando a planilha…" onClick={() => { void baixarDados(); }}>Baixar meus dados</Botao>
        </div>
        {erroDados && <EstadoErro mensagem={erroDados} />}
      </section>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Tamanho do texto</h2>
        <p className="m-0 text-texto-2">Vale só para este aparelho.</p>
        <Escolha rotulo="Escolha o tamanho" opcoes={TAMANHOS} valor={tamanho} aoMudar={definirTamanhoTexto} tour="ajustes-tamanho" />
      </section>

      {perfil.papel === 'suporte' && (
        <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
          <h2 className="m-0 text-bloco font-semibold">Suporte</h2>
          <Link to="/ajustes/diagnostico" className="inline-flex min-h-13 items-center gap-3 self-start rounded-canto border-2 border-marca px-5 font-semibold text-marca no-underline hover:bg-marca-suave">
            <Icone nome="diagnostico" /> Abrir diagnóstico
          </Link>
          <Link to="/importar/produtos" className="botao-link" data-tour="ajustes-importar-produtos">Trazer produtos de uma planilha</Link>
          <Link to="/importar/clientes" className="botao-link" data-tour="ajustes-importar-clientes">Trazer clientes de uma planilha</Link>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Sair</h2>
        {erro && <EstadoErro mensagem={erro} />}
        <div className="flex flex-wrap gap-3">
          <Botao variante="secundario" icone={<Icone nome="sair" />} ocupado={ocupado === 'sair'} textoOcupado="Saindo…" onClick={() => { void executarSaida(false); }}>Sair deste aparelho</Botao>
          <Botao variante="discreto" onClick={() => { setConfirmarTodos(true); }}>Sair de todos os aparelhos</Botao>
        </div>
      </section>

      <Confirmacao
        aberta={confirmarTodos}
        titulo="Sair de todos os aparelhos?"
        textoConfirmar="Sair de todos os aparelhos"
        textoVoltar="Não, continuar aqui"
        aoConfirmar={() => { void executarSaida(true); }}
        aoVoltar={() => { setConfirmarTodos(false); }}
        ocupado={ocupado === 'todos'}
      >
        <p className="m-0">O sistema vai pedir o e-mail e a senha de novo no notebook, no celular e em qualquer outro aparelho. Use isso se perdeu um aparelho.</p>
      </Confirmacao>
    </Pagina>
  );
}
