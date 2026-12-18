-- Prepara um PostgreSQL vazio para receber a cópia (14.4, passo 5): papéis, auth.uid() de mentira,
-- extensões no esquema extensions e o esquema public vazio. NUNCA aplicar em um projeto Supabase.
\ir ../../testes/banco/supabase-stub.sql
do $$ begin create role backup_leitor nologin bypassrls; exception when duplicate_object then null; end $$;
create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;
drop schema if exists public cascade;
drop schema if exists privado cascade;
