-- O Supabase concede, por padrão, todos os privilégios em objetos novos de public para anon e
-- authenticated. O laço de 11.3 fecha as tabelas, mas não as visões. Encontrado pela conferência
-- do projeto de desenvolvimento em 17/12/2026. Visões ficam só com leitura, e só para authenticated.
revoke all on public.vendas_resumo, public.parcelas_situacao from public, anon, authenticated;
grant select on public.vendas_resumo, public.parcelas_situacao to authenticated;
