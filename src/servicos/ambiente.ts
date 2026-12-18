/** Configuração pública do pacote (13.3). Nada aqui é segredo. */
function ler(nome: string, valor: string | undefined): string {
  if (!valor) throw new Error(`Configuração ausente: ${nome}. Veja .env.exemplo.`);
  return valor;
}

export const ambiente = {
  supabaseUrl: ler('VITE_SUPABASE_URL', import.meta.env.VITE_SUPABASE_URL as string | undefined),
  supabaseChave: ler('VITE_SUPABASE_CHAVE', import.meta.env.VITE_SUPABASE_CHAVE as string | undefined),
  telefoneSuporte: (import.meta.env.VITE_TELEFONE_SUPORTE as string | undefined) ?? '',
  nomeLoja: (import.meta.env.VITE_NOME_LOJA as string | undefined) ?? 'Marilda Jóias',
  versao: (import.meta.env.VITE_VERSAO as string | undefined) ?? 'desenvolvimento',
};
