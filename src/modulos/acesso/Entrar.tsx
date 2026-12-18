import { useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { CampoTexto } from '../../componentes/CampoTexto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { ambiente } from '../../servicos/ambiente';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { emailLembrado } from '../../servicos/preferencias';
import { useSessao } from '../../servicos/sessao';

/** Entrar (7.1). Sem cadastro público: as contas são criadas pelo suporte. */
export function Entrar() {
  const { entrar } = useSessao();
  const [email, setEmail] = useState(emailLembrado.ler());
  const [senha, setSenha] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erros, setErros] = useState<{ email?: string; senha?: string; geral?: string }>({});

  async function enviar(e: SyntheticEvent) {
    e.preventDefault();
    const emailLimpo = email.trim();
    const novos: typeof erros = {};
    if (!emailLimpo) novos.email = mensagemDeErro('EMAIL_VAZIO');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) novos.email = mensagemDeErro('EMAIL_INVALIDO');
    if (!senha) novos.senha = mensagemDeErro('SENHA_VAZIA');
    setErros(novos);
    if (Object.keys(novos).length) return;
    setOcupado(true);
    try {
      await entrar(emailLimpo, senha);
      emailLembrado.guardar(emailLimpo);
    } catch (erro) {
      setErros({ geral: mensagemDeErro(codigoDoErro(erro)) });
      setOcupado(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="flex w-full max-w-md flex-col gap-6 rounded-canto border border-linha bg-superficie p-6 sm:p-8">
        <div>
          <p className="m-0 text-bloco font-semibold">{ambiente.nomeLoja}</p>
          <div className="mt-2 h-0.5 w-16 bg-ouro" aria-hidden="true" />
        </div>
        <h1 className="m-0 text-[1.3333rem] font-[650] sm:text-titulo">Entrar</h1>
        <form noValidate className="flex flex-col gap-5" onSubmit={(e) => { void enviar(e); }}>
          {erros.geral && <EstadoErro mensagem={erros.geral} />}
          <CampoTexto rotulo="E-mail" type="email" inputMode="email" autoComplete="username" value={email} erro={erros.email}
            onChange={(e) => { setEmail(e.target.value); }} />
          <CampoTexto rotulo="Senha" type={mostrar ? 'text' : 'password'} autoComplete="current-password" value={senha} erro={erros.senha}
            onChange={(e) => { setSenha(e.target.value); }} />
          <Botao variante="discreto" className="self-start" aria-pressed={mostrar} onClick={() => { setMostrar((m) => !m); }}>
            {mostrar ? 'Esconder senha' : 'Mostrar senha'}
          </Botao>
          <Botao type="submit" variante="principal" larguraTotal ocupado={ocupado} textoOcupado="Entrando…">Entrar no sistema</Botao>
        </form>
        <Link to="/esqueci-a-senha" className="min-h-12 self-start py-2 font-semibold text-marca underline underline-offset-4">Esqueci a senha</Link>
      </div>
    </main>
  );
}
