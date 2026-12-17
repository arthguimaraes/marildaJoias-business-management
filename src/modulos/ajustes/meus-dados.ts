import { hojeEmSaoPaulo } from '../../dominio/datas';
import { type Aba, baixarXlsx, reais } from '../../servicos/planilha';
import { rpc } from '../../servicos/supabase';

// "Baixar meus dados" (RF-59, 7.10): clientes, produtos, vendas e valores a receber em uma planilha.

export interface MeusDados {
  clientes: { nome: string; telefone: string | null; whatsapp: string | null; email: string | null; aniversario: string | null; endereco: string | null; observacoes: string | null; ativo: boolean; saldo: number }[];
  produtos: { codigo: string | null; nome: string; categoria: string; preco_venda: number; preco_custo: number | null; quantidade: number; tamanho: string | null; material: string | null; fornecedor: string | null; ativo: boolean }[];
  vendas: { numero: number; data: string; tipo: string; cliente: string | null; total: number; status: string; observacoes: string | null }[];
  a_receber: { cliente: string; telefone: string | null; saldo: number }[];
}

const simNao = (b: boolean) => (b ? 'Sim' : 'Não');

export function abasDosMeusDados(d: MeusDados): Aba[] {
  return [
    { nome: 'Clientes', linhas: [
      ['Nome', 'Telefone', 'WhatsApp', 'E-mail', 'Aniversário', 'Endereço', 'Observações', 'Ativo', 'Deve (R$)'],
      ...d.clientes.map((c) => [c.nome, c.telefone ?? '', c.whatsapp ?? '', c.email ?? '', c.aniversario ?? '', c.endereco ?? '', c.observacoes ?? '', simNao(c.ativo), reais(c.saldo)]),
    ] },
    { nome: 'Produtos', linhas: [
      ['Código', 'Nome', 'Categoria', 'Preço de venda (R$)', 'Custo (R$)', 'Quantidade', 'Tamanho', 'Material', 'Fornecedor', 'Ativo'],
      ...d.produtos.map((p) => [p.codigo ?? '', p.nome, p.categoria, reais(p.preco_venda), p.preco_custo === null ? '' : reais(p.preco_custo), p.quantidade, p.tamanho ?? '', p.material ?? '', p.fornecedor ?? '', simNao(p.ativo)]),
    ] },
    { nome: 'Vendas', linhas: [
      ['Número', 'Data', 'Tipo', 'Cliente', 'Total (R$)', 'Situação', 'Observações'],
      ...d.vendas.map((v) => [v.numero, v.data, v.tipo, v.cliente ?? '', reais(v.total), v.status, v.observacoes ?? '']),
    ] },
    { nome: 'A receber', linhas: [
      ['Cliente', 'Telefone', 'Deve (R$)'],
      ...d.a_receber.map((a) => [a.cliente, a.telefone ?? '', reais(a.saldo)]),
    ] },
  ];
}

export async function baixarMeusDados(): Promise<void> {
  const dados = await rpc<MeusDados>('exportar_tudo', {});
  baixarXlsx(`meus-dados-${hojeEmSaoPaulo()}.xlsx`, abasDosMeusDados(dados));
}
