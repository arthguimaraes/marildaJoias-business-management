-- Fase 6 · progresso dos tutoriais (15.2, 15.3). Cada pessoa vê e grava só o próprio progresso.

create function public.listar_progresso_tutoriais()
returns table (tutorial text, versao int, passo int, status text, atualizado_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil();
begin
  return query select t.tutorial, t.versao, t.passo, t.status, t.atualizado_em
    from public.tutoriais_progresso t where t.perfil_id = v_perfil order by t.tutorial;
end $$;

create function public.salvar_progresso_tutorial(p_chave uuid, p_tutorial text, p_versao int, p_passo int, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antes jsonb; v_depois jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_progresso_tutorial',
    jsonb_build_object('t', p_tutorial, 'v', p_versao, 'p', p_passo, 's', p_status));
  if v_salvo is not null then return v_salvo; end if;
  if p_tutorial is null or p_tutorial !~ '^T-[0-9]{2}$' or p_versao is null or p_versao < 1
     or p_passo is null or p_passo < 0 or p_passo > 50
     or p_status not in ('em_andamento', 'concluido', 'dispensado') then
    raise exception 'TUTORIAL_INVALIDO' using errcode = 'P0001';
  end if;
  select to_jsonb(t) into v_antes from public.tutoriais_progresso t where t.perfil_id = v_perfil and t.tutorial = p_tutorial;
  insert into public.tutoriais_progresso as t (perfil_id, tutorial, versao, passo, status, atualizado_em)
  values (v_perfil, p_tutorial, p_versao, p_passo, p_status, now())
  on conflict (perfil_id, tutorial) do update
    set versao = excluded.versao, passo = excluded.passo, status = excluded.status, atualizado_em = now()
  returning jsonb_build_object('tutorial', t.tutorial, 'versao', t.versao, 'passo', t.passo, 'status', t.status) into v_depois;
  perform privado.auditar(v_perfil, 'salvar_progresso_tutorial', 'tutoriais_progresso', v_perfil, v_antes, v_depois);
  return privado.concluir_operacao(p_chave, v_depois);
end $$;

revoke all on function public.listar_progresso_tutoriais() from public, anon;
grant execute on function public.listar_progresso_tutoriais() to authenticated;
revoke all on function public.salvar_progresso_tutorial(uuid, text, int, int, text) from public, anon;
grant execute on function public.salvar_progresso_tutorial(uuid, text, int, int, text) to authenticated;
