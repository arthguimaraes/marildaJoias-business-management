import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { Esqueleto } from '../componentes/Esqueleto';
import { EstadoErro } from '../componentes/EstadoErro';
import { mensagemDeErro } from '../servicos/mensagens-erro';
import { useSessao } from '../servicos/sessao';
import { Moldura } from './Moldura';

// Divisão por rota (18.4).
const CopiaSeguranca = lazy(() => import('../modulos/ajustes/CopiaSeguranca').then((m) => ({ default: m.CopiaSeguranca })));
const Entrar = lazy(() => import('../modulos/acesso/Entrar').then((m) => ({ default: m.Entrar })));
const EsqueciSenha = lazy(() => import('../modulos/acesso/EsqueciSenha').then((m) => ({ default: m.EsqueciSenha })));
const SemPerfil = lazy(() => import('../modulos/acesso/SemPerfil').then((m) => ({ default: m.SemPerfil })));
const Inicio = lazy(() => import('../modulos/inicio/Inicio').then((m) => ({ default: m.Inicio })));
const Ajustes = lazy(() => import('../modulos/ajustes/Ajustes').then((m) => ({ default: m.Ajustes })));
const ListaProdutos = lazy(() => import('../modulos/produtos/ListaProdutos').then((m) => ({ default: m.ListaProdutos })));
const FormProduto = lazy(() => import('../modulos/produtos/FormProduto').then((m) => ({ default: m.FormProduto })));
const DetalheProduto = lazy(() => import('../modulos/produtos/DetalheProduto').then((m) => ({ default: m.DetalheProduto })));
const AjustarEstoque = lazy(() => import('../modulos/produtos/AjustarEstoque').then((m) => ({ default: m.AjustarEstoque })));
const CadastroSerie = lazy(() => import('../modulos/produtos/CadastroSerie').then((m) => ({ default: m.CadastroSerie })));
const ImportarProdutos = lazy(() => import('../modulos/importacao/Importar').then((m) => ({ default: m.ImportarProdutos })));
const ImportarClientes = lazy(() => import('../modulos/importacao/Importar').then((m) => ({ default: m.ImportarClientes })));
const ListaClientes = lazy(() => import('../modulos/clientes/ListaClientes').then((m) => ({ default: m.ListaClientes })));
const FormCliente = lazy(() => import('../modulos/clientes/FormCliente').then((m) => ({ default: m.FormCliente })));
const FichaCliente = lazy(() => import('../modulos/clientes/FichaCliente').then((m) => ({ default: m.FichaCliente })));
const Categorias = lazy(() => import('../modulos/ajustes/Categorias').then((m) => ({ default: m.Categorias })));
const Fornecedores = lazy(() => import('../modulos/ajustes/Fornecedores').then((m) => ({ default: m.Fornecedores })));
const FormasPagamento = lazy(() => import('../modulos/ajustes/FormasPagamento').then((m) => ({ default: m.FormasPagamento })));
const Loja = lazy(() => import('../modulos/ajustes/Loja').then((m) => ({ default: m.Loja })));
const NovaVenda = lazy(() => import('../modulos/vendas/NovaVenda').then((m) => ({ default: m.NovaVenda })));
const ListaVendas = lazy(() => import('../modulos/vendas/ListaVendas').then((m) => ({ default: m.ListaVendas })));
const DetalheVenda = lazy(() => import('../modulos/vendas/DetalheVenda').then((m) => ({ default: m.DetalheVenda })));
const AReceber = lazy(() => import('../modulos/receber/AReceber').then((m) => ({ default: m.AReceber })));
const ReceberPagamento = lazy(() => import('../modulos/receber/ReceberPagamento').then((m) => ({ default: m.ReceberPagamento })));
const SaldoAnterior = lazy(() => import('../modulos/receber/SaldoAnterior').then((m) => ({ default: m.SaldoAnterior })));
const Mais = lazy(() => import('../modulos/mais/Mais').then((m) => ({ default: m.Mais })));
const Financeiro = lazy(() => import('../modulos/financeiro/Financeiro').then((m) => ({ default: m.Financeiro })));
const Ajuda = lazy(() => import('../modulos/ajuda/Ajuda').then((m) => ({ default: m.Ajuda })));
const Relatorios = lazy(() => import('../modulos/relatorios/Relatorios').then((m) => ({ default: m.Relatorios })));
const RelatorioDetalhe = lazy(() => import('../modulos/relatorios/RelatorioDetalhe').then((m) => ({ default: m.RelatorioDetalhe })));
const NovoLancamento = lazy(() => import('../modulos/financeiro/NovoLancamento').then((m) => ({ default: m.NovoLancamento })));
const CompletarCustos = lazy(() => import('../modulos/financeiro/CompletarCustos').then((m) => ({ default: m.CompletarCustos })));
const CorrigirVenda = lazy(() => import('../modulos/vendas/NovaVenda').then((m) => ({ default: m.CorrigirVenda })));
const DevolverVenda = lazy(() => import('../modulos/vendas/DevolverVenda').then((m) => ({ default: m.DevolverVenda })));
const VendaSalva = lazy(() => import('../modulos/vendas/VendaSalva').then((m) => ({ default: m.VendaSalva })));
const Diagnostico = lazy(() => import('../modulos/diagnostico/Diagnostico').then((m) => ({ default: m.Diagnostico })));

function Carregando() {
  return <div className="p-6"><Esqueleto /></div>;
}

function SoSuporte({ children }: { children: ReactNode }) {
  const { estado } = useSessao();
  if (estado.fase !== 'dentro' || estado.perfil.papel !== 'suporte') return <Navigate to="/ajustes" replace />;
  return children;
}

export function Rotas() {
  const { estado, recarregar } = useSessao();

  if (estado.fase === 'carregando') return <Carregando />;
  if (estado.fase === 'erro') {
    return <div className="mx-auto max-w-md p-6"><EstadoErro mensagem={mensagemDeErro(estado.codigo, 'ler')} aoTentarDeNovo={recarregar} /></div>;
  }

  return (
    <Suspense fallback={<Carregando />}>
      {estado.fase === 'fora' ? (
        <Routes>
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/esqueci-a-senha" element={<EsqueciSenha />} />
          <Route path="*" element={<Navigate to="/entrar" replace />} />
        </Routes>
      ) : estado.fase === 'sem_perfil' ? (
        <SemPerfil />
      ) : (
        <Routes>
          <Route element={<Moldura />}>
            <Route index element={<Inicio />} />
            <Route path="produtos" element={<ListaProdutos />} />
            <Route path="produtos/novo" element={<FormProduto />} />
            <Route path="produtos/serie" element={<CadastroSerie />} />
            <Route path="produtos/:id" element={<DetalheProduto />} />
            <Route path="produtos/:id/editar" element={<FormProduto />} />
            <Route path="produtos/:id/estoque" element={<AjustarEstoque />} />
            <Route path="importar/produtos" element={<ImportarProdutos />} />
            <Route path="importar/clientes" element={<ImportarClientes />} />
            <Route path="clientes" element={<ListaClientes />} />
            <Route path="clientes/novo" element={<FormCliente />} />
            <Route path="clientes/:id" element={<FichaCliente />} />
            <Route path="clientes/:id/editar" element={<FormCliente />} />
            <Route path="vendas" element={<ListaVendas />} />
            <Route path="vendas/:id" element={<DetalheVenda />} />
            <Route path="vendas/:id/devolver" element={<DevolverVenda />} />
            <Route path="vendas/:id/corrigir" element={<CorrigirVenda />} />
            <Route path="vendas/nova" element={<NovaVenda />} />
            <Route path="vendas/:id/salva" element={<VendaSalva />} />
            <Route path="a-receber" element={<AReceber />} />
            <Route path="a-receber/divida-antiga" element={<SaldoAnterior />} />
            <Route path="receber/:clienteId" element={<ReceberPagamento />} />
            <Route path="mais" element={<Mais />} />
            <Route path="ajustes" element={<Ajustes />} />
            <Route path="ajustes/categorias" element={<Categorias />} />
            <Route path="ajustes/fornecedores" element={<Fornecedores />} />
            <Route path="ajustes/formas" element={<FormasPagamento />} />
            <Route path="ajustes/copia" element={<CopiaSeguranca />} />
            <Route path="ajustes/loja" element={<Loja />} />
            <Route path="ajustes/diagnostico" element={<SoSuporte><Diagnostico /></SoSuporte>} />
            <Route path="financeiro" element={<Financeiro />} />
            <Route path="financeiro/novo" element={<NovoLancamento />} />
            <Route path="financeiro/custos" element={<CompletarCustos />} />
            <Route path="ajuda" element={<Ajuda />} />
            <Route path="relatorios" element={<Relatorios />} />
            <Route path="relatorios/:nome" element={<RelatorioDetalhe />} />
          </Route>
          <Route path="/entrar" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </Suspense>
  );
}
