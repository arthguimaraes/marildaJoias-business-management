-- Simula o que o Supabase já traz pronto, para rodar as migrações em PostgreSQL puro (testes, CI,
-- ensaio de restauração, 14.4). NUNCA aplicar em um projeto Supabase.
-- Papéis são do servidor inteiro: tolera outro teste criando o mesmo papel ao mesmo tempo.
do $$ begin create role anon nologin; exception when duplicate_object or unique_violation then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object or unique_violation then null; end $$;
create schema if not exists auth;
grant usage on schema auth to anon, authenticated;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
