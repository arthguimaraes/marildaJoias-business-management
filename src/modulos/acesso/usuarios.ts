/**
 * Login por usuário (RF-01): nomes curtos que apontam para o e-mail da conta no Supabase Auth.
 * E-mails não são segredo; as senhas ficam só no Supabase.
 * Quem digita um e-mail completo continua entrando com ele.
 */
const USUARIOS: Readonly<Record<string, string>> = {
  marildajoias: 'arthurgm90423@hotmail.com',
  admin: 'aguimaraesm@hotmail.com',
};

/** Devolve o e-mail da conta, ou undefined se o usuário não existe. */
export function emailDoUsuario(texto: string): string | undefined {
  const limpo = texto.trim().toLowerCase();
  if (!limpo) return undefined;
  if (limpo.includes('@')) return limpo;
  return USUARIOS[limpo];
}
