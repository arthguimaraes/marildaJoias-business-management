import { Link } from 'react-router';
import { formatarTelefone } from '../../dominio/telefone';
import { Marca } from '../../componentes/Marca';
import { ambiente } from '../../servicos/ambiente';

/**
 * 7.1 e D-06. Enquanto não houver servidor de e-mail próprio (13.1), o padrão adotado é o suporte
 * redefinir a senha pelo painel. O envio de código por e-mail entra quando a D-06 for decidida.
 */
export function EsqueciSenha() {
  const tel = ambiente.telefoneSuporte;
  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="flex w-full max-w-md flex-col gap-5 rounded-canto border border-linha bg-superficie p-6 sm:p-8">
        <Marca tamanho="grande" centralizada />
        <h1 className="m-0 text-[1.3333rem] font-[650] sm:text-titulo">Esqueci a senha</h1>
        <p className="m-0">Não tem problema. Fale com o suporte, que ele cria uma senha nova para você.</p>
        {tel ? (
          <div className="flex flex-col gap-3">
            <a href={`https://wa.me/${tel}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center justify-center rounded-canto bg-marca px-5 font-semibold text-white no-underline">
              Chamar o suporte no WhatsApp
            </a>
            <a href={`tel:+${tel}`} className="inline-flex min-h-13 items-center justify-center rounded-canto border-2 border-marca px-5 font-semibold text-marca no-underline">
              Ligar para {formatarTelefone(tel)}
            </a>
          </div>
        ) : (
          <p className="m-0">Ligue para o seu suporte de sempre.</p>
        )}
        <Link to="/entrar" className="min-h-12 self-start py-2 font-semibold text-marca underline underline-offset-4">← Voltar para Entrar</Link>
      </div>
    </main>
  );
}
