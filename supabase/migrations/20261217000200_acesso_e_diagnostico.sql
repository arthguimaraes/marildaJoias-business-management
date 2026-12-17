-- Fase 0 · Acesso (RF-03, 13.2) e Diagnóstico básico (RF-63, 18.6).

-- 11.4, item 1: o PostgreSQL (e o Supabase) concedem execução e acesso por padrão.
-- Daqui em diante, nada novo em public fica aberto sem concessão explícita.
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema privado revoke execute on functions from public;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all tables in schema privado from public, anon, authenticated;

-- Padrão de 11.4, item 2: primeira linha de toda função. Devolve o perfil ou falha.
create function privado.exigir_perfil(p_papel text default null) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid; v_papel text;
begin
  select id, papel into v_id, v_papel from public.perfis where auth_user_id = auth.uid() and ativo;
  if v_id is null then raise exception 'SEM_ACESSO' using errcode = 'P0001'; end if;
  if p_papel is not null and v_papel <> p_papel then raise exception 'SEM_PERMISSAO' using errcode = 'P0001'; end if;
  return v_id;
end $$;
revoke all on function privado.exigir_perfil(text) from public, anon;
grant execute on function privado.exigir_perfil(text) to authenticated;

-- Quem está usando o sistema. A tela usa para saber o papel e o nome.
create function public.meu_perfil() returns table (id uuid, nome text, papel text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query select p.id, p.nome, p.papel from public.perfis p where p.auth_user_id = auth.uid() and p.ativo;
end $$;

-- Chamada mínima para medir o tempo até o banco (18.6).
create function public.ping() returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return now();
end $$;

-- Diagnóstico básico, só para o suporte (13.2). Nada é enviado automaticamente: a tela só mostra.
create function public.diagnostico_basico() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_problemas jsonb; v_total int;
begin
  perform privado.exigir_perfil('suporte');
  select count(*)::int, coalesce(jsonb_agg(to_jsonb(x)) filter (where x.n <= 20), '[]'::jsonb)
    into v_total, v_problemas
    from (select row_number() over () as n, i.* from public.verificar_integridade() i) x;
  return jsonb_build_object(
    'versao_banco', current_setting('server_version'),
    'hoje', privado.hoje(),
    'tamanho_banco_bytes', pg_database_size(current_database()),
    'contagens', jsonb_build_object(
      'produtos', (select count(*) from public.produtos),
      'clientes', (select count(*) from public.clientes),
      'vendas', (select count(*) from public.vendas),
      'recebimentos', (select count(*) from public.recebimentos),
      'movimentos_estoque', (select count(*) from public.movimentos_estoque)),
    'ultimo_backup', (select to_jsonb(b) from (
        select concluido_em, status from public.backup_execucoes
         where status = 'verificado' order by concluido_em desc limit 1) b),
    'integridade_total', v_total,
    'integridade_problemas', v_problemas);
end $$;

-- verificar_integridade() não é chamada pelo navegador: o suporte a vê pelo diagnóstico,
-- e o backup e os testes a usam com papel próprio.
revoke all on function public.verificar_integridade() from public, anon, authenticated;

revoke all on function public.meu_perfil(), public.ping(), public.diagnostico_basico() from public, anon;
grant execute on function public.meu_perfil(), public.ping(), public.diagnostico_basico() to authenticated;
