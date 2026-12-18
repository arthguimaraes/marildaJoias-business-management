-- Prepara um PostgreSQL vazio para receber a cópia (14.4, passo 5): papéis, auth.uid() de mentira,
-- extensões no esquema extensions e o esquema public vazio. NUNCA aplicar em um projeto Supabase.
\ir ../../testes/banco/supabase-stub.sql
-- Papéis do Supabase que aparecem nas permissões da cópia (só no banco de ensaio).
do $$
declare r text;
begin
  foreach r in array array['service_role', 'supabase_admin', 'authenticator', 'dashboard_user',
                           'supabase_auth_admin', 'supabase_storage_admin', 'pgbouncer'] loop
    begin execute format('create role %I nologin', r);
    exception when duplicate_object or unique_violation then null; end;
  end loop;
end $$;
do $$ begin create role backup_leitor nologin bypassrls; exception when duplicate_object then null; end $$;
create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;
drop schema if exists public cascade;
drop schema if exists privado cascade;
