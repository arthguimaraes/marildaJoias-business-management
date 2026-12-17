-- Fase 3 · Backup e restauração (seção 14, RF-56 a RF-58).
-- O papel do backup só lê, mais escrita em backup_execucoes, e enxerga as linhas apesar da RLS (14.4).
-- Sem senha aqui: o responsável define a senha no painel do Supabase e a registra como segredo do GitHub.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'backup_leitor') then
    create role backup_leitor nologin bypassrls;
  end if;
end $$;

grant usage on schema public, privado to backup_leitor;
grant select on all tables in schema public to backup_leitor;
grant select on all tables in schema privado to backup_leitor;
grant select on all sequences in schema public, privado to backup_leitor;
grant insert, update on public.backup_execucoes to backup_leitor;
grant execute on function public.verificar_integridade() to backup_leitor;

-- Etapa 2 e 6: o que é contado na origem e conferido na cópia restaurada.
create function privado.contagens_backup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := '{}'::jsonb; t text; n bigint;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'backup_execucoes' order by 1 loop
    execute format('select count(*) from public.%I', t) into n;
    v := v || jsonb_build_object(t, n);
  end loop;
  return jsonb_build_object(
    'linhas', v,
    'soma_movimentos_estoque', (select coalesce(sum(quantidade), 0) from public.movimentos_estoque),
    'soma_creditos_cliente', (select coalesce(sum(valor), 0) from public.creditos_cliente));
end $$;

-- Etapa 3 do 14.3: decide se precisa copiar. Compara DATAS de calendário em Brasília, não horas.
-- Verificado na segunda (dia D) e intervalo 3: na quinta (D+3) roda; na quarta (D+2) encerra.
create function privado.backup_necessario(p_intervalo int, p_motivo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_motivo <> 'automatico' or not exists (
    select 1 from public.backup_execucoes
     where status = 'verificado'
       and privado.hoje() - (concluido_em at time zone 'America/Sao_Paulo')::date < p_intervalo)
$$;

-- Identificadores anonimizados que vão no manifesto (13.x): só ids, nenhum dado pessoal.
create function privado.ids_anonimizados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(id order by id), '[]'::jsonb) from public.clientes where anonimizado_em is not null
$$;

revoke all on function privado.contagens_backup(), privado.backup_necessario(int, text), privado.ids_anonimizados()
  from public, anon, authenticated;
grant execute on function privado.contagens_backup(), privado.backup_necessario(int, text), privado.ids_anonimizados()
  to backup_leitor;

-- Tela Cópia de segurança (14.9): dona e suporte leem; ninguém grava pelo navegador.
create function public.situacao_backup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if privado.perfil_atual() is null then
    raise exception 'SEM_PERFIL' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'hoje', privado.hoje(),
    'ultimo_verificado', (select to_jsonb(b) from (
        select id, concluido_em, motivo from public.backup_execucoes
         where status = 'verificado' order by concluido_em desc limit 1) b),
    'em_andamento', exists (select 1 from public.backup_execucoes
         where status = 'em_andamento' and iniciado_em > now() - interval '2 hours'),
    'historico', (select coalesce(jsonb_agg(to_jsonb(h) order by h.iniciado_em desc), '[]'::jsonb) from (
        select id, iniciado_em, concluido_em, motivo, status, tamanho_bytes, imagens_total
          from public.backup_execucoes order by iniciado_em desc limit 30) h));
end $$;

revoke all on function public.situacao_backup() from public, anon;
grant execute on function public.situacao_backup() to authenticated;
