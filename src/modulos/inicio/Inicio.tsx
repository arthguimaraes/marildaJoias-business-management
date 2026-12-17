import { Pagina } from '../../componentes/Pagina';
import { usePerfil } from '../../servicos/sessao';

/**
 * Início da Fase 0. Os cartões, atalhos e listas de 7.2 chegam na Fase 2, com a função
 * painel_inicial; até lá, só o que já funciona aparece (24.2, item 12).
 */
export function Inicio() {
  const perfil = usePerfil();
  return (
    <Pagina titulo="Início">
      <p className="m-0">Olá, {perfil.nome}. Tudo pronto para começar.</p>
    </Pagina>
  );
}
