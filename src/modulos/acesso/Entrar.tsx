import { useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { CampoTexto } from '../../componentes/CampoTexto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Marca } from '../../componentes/Marca';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { emailLembrado } from '../../servicos/preferencias';
import { useSessao } from '../../servicos/sessao';
import { emailDoUsuario } from './usuarios';

/** Entrar (7.1). Sem cadastro público: as contas são criadas pelo suporte. */
export function Entrar() {
  const { entrar } = useSessao();
  const [email, setEmail] = useState(emailLembrado.ler());
  const [senha, setSenha] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erros, setErros] = useState<{ email?: string; senha?: string; geral?: string; codigo?: string }>({});

  async function enviar(e: SyntheticEvent) {
    e.preventDefault();
    const usuarioLimpo = email.trim();
    const novos: typeof erros = {};
    if (!usuarioLimpo) novos.email = mensagemDeErro('USUARIO_VAZIO');
    else if (usuarioLimpo.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(usuarioLimpo)) novos.email = mensagemDeErro('EMAIL_INVALIDO');
    if (!senha) novos.senha = mensagemDeErro('SENHA_VAZIA');
    setErros(novos);
    if (Object.keys(novos).length) return;
    // Usuário desconhecido recebe a mesma mensagem de senha errada (não revela quem existe).
    const conta = emailDoUsuario(usuarioLimpo);
    if (!conta) { setErros({ geral: mensagemDeErro('LOGIN_INVALIDO') }); return; }
    setOcupado(true);
    try {
      await entrar(conta, senha);
      emailLembrado.guardar(usuarioLimpo);
    } catch (erro) {
      const codigo = codigoDoErro(erro);
      setErros({ geral: mensagemDeErro(codigo), codigo });
      setOcupado(false);
    }
  }

  return (
    <main className="bg-login flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="flex w-full max-w-md flex-col gap-6 rounded-canto border border-linha bg-superficie p-6 sm:p-8">
        <Marca tamanho="grande" centralizada />
        <h1 className="m-0 text-[1.3333rem] font-[650] sm:text-titulo">Entrar</h1>
        <form noValidate className="flex flex-col gap-5" onSubmit={(e) => { void enviar(e); }}>
          {erros.geral && (
            <EstadoErro
              mensagem={erros.geral}
              {...(erros.codigo === 'SEM_CONEXAO' || erros.codigo === 'MUITAS_TENTATIVAS'
                ? { aoTentarDeNovo: () => { setErros({}); } }
                : {})}
            />
          )}
          <CampoTexto rotulo="Usuário" tour="entrar-usuario" type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" value={email} erro={erros.email}
            onChange={(e) => { setEmail(e.target.value); }} />
          <CampoTexto rotulo="Senha" tour="entrar-senha" type={mostrar ? 'text' : 'password'} autoComplete="current-password" value={senha} erro={erros.senha}
            onChange={(e) => { setSenha(e.target.value); }} />
          <Botao variante="discreto" tour="mostrar-senha" className="self-start" aria-pressed={mostrar} onClick={() => { setMostrar((m) => !m); }}>
            {mostrar ? 'Esconder senha' : 'Mostrar senha'}
          </Botao>
          <Botao type="submit" tour="entrar" variante="principal" larguraTotal ocupado={ocupado} textoOcupado="Entrando…">Entrar no sistema</Botao>
        </form>
        <Link to="/esqueci-a-senha" className="min-h-12 self-start py-2 font-semibold text-marca underline underline-offset-4">Esqueci a senha</Link>
      </div>
    </main>
  );
}
