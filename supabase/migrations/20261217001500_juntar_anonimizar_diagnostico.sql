-- Fase 7: juntar cadastros de clientes (RF-19, 13.5), anonimizar (13.5, só suporte) e diagnóstico completo (18.6).

-- ============ JUNTAR CLIENTES ============
create function public.juntar_clientes(p_chave uuid, p_manter uuid, p_remover uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil uuid := privado.exigir_perfil();
  v_salvo jsonb;
  v_manter public.clientes;
  v_remover public.clientes;
  v_vendas int;
  v_creditos int;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'juntar_clientes',
    jsonb_build_object('manter', p_manter, 'remover', p_remover));
  if v_salvo is not null then return v_salvo; end if;

  if p_manter is null or p_remover is null or p_manter = p_remover then
    raise exception 'CLIENTES_IGUAIS' using errcode = 'P0001';
  end if;
  select * into v_manter from public.clientes where id = p_manter for update;
  select * into v_remover from public.clientes where id = p_remover for update;
  if v_manter.id is null or v_remover.id is null then
    raise exception 'CLIENTE_NAO_ENCONTRADO' using errcode = 'P0001';
  end if;
  if v_manter.anonimizado_em is not null or v_remover.anonimizado_em is not null then
    raise exception 'CLIENTE_ANONIMIZADO' using errcode = 'P0001';
  end if;

  update public.vendas set cliente_id = p_manter where cliente_id = p_remover;
  get diagnostics v_vendas = row_count;

  perform set_config('privado.manutencao', 'sim', true);
  update public.creditos_cliente set cliente_id = p_manter where cliente_id = p_remover;
  get diagnostics v_creditos = row_count;
  perform set_config('privado.manutencao', '', true);

  -- Completa só o que está vazio no cadastro mantido.
  update public.clientes set
    telefone = coalesce(telefone, v_remover.telefone),
    whatsapp = coalesce(whatsapp, v_remover.whatsapp),
    email = coalesce(email, v_remover.email),
    endereco = coalesce(endereco, v_remover.endereco),
    aniversario_dia = case when aniversario_dia is null then v_remover.aniversario_dia else aniversario_dia end,
    aniversario_mes = case when aniversario_dia is null then v_remover.aniversario_mes else aniversario_mes end,
    aniversario_ano = case when aniversario_dia is null and aniversario_ano is null then v_remover.aniversario_ano else aniversario_ano end,
    ativo = true,
    atualizado_em = now()
  where id = p_manter;

  update public.clientes set ativo = false, atualizado_em = now() where id = p_remover;

  perform privado.auditar(v_perfil, 'cliente.juntado', 'clientes', p_manter,
    jsonb_build_object('mantido', to_jsonb(v_manter), 'removido', to_jsonb(v_remover)),
    jsonb_build_object('vendas_movidas', v_vendas, 'creditos_movidos', v_creditos));

  return privado.concluir_operacao(p_chave, jsonb_build_object(
    'id', p_manter, 'arquivado', p_remover, 'vendas_movidas', v_vendas, 'creditos_movidos', v_creditos));
end $$;
revoke all on function public.juntar_clientes(uuid, uuid, uuid) from public, anon;
grant execute on function public.juntar_clientes(uuid, uuid, uuid) to authenticated;

-- ============ ANONIMIZAR CLIENTE ============
create sequence privado.cliente_anonimizada_seq start 1;

-- Apaga as chaves pessoais de um jsonb de cliente (usado em auditoria e importação).
create function privado.sem_dados_pessoais(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when p is null or jsonb_typeof(p) <> 'object' then p
    else p - array['nome','telefone','whatsapp','email','endereco','observacoes',
                   'aniversario_dia','aniversario_mes','aniversario_ano','busca','mantido','removido']
  end
$$;
revoke all on function privado.sem_dados_pessoais(jsonb) from public, anon, authenticated;

create function public.anonimizar_cliente(p_chave uuid, p_cliente uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil uuid := privado.exigir_perfil('suporte');
  v_salvo jsonb;
  v_cliente public.clientes;
  v_numero bigint;
  v_id text := p_cliente::text;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'anonimizar_cliente', jsonb_build_object('cliente', p_cliente));
  if v_salvo is not null then return v_salvo; end if;

  select * into v_cliente from public.clientes where id = p_cliente for update;
  if v_cliente.id is null then raise exception 'CLIENTE_NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if v_cliente.anonimizado_em is not null then raise exception 'CLIENTE_ANONIMIZADO' using errcode = 'P0001'; end if;
  if privado.saldo_cliente(p_cliente) > 0 then raise exception 'SALDO_EM_ABERTO' using errcode = 'P0001'; end if;

  v_numero := nextval('privado.cliente_anonimizada_seq');
  update public.clientes set
    nome = 'Cliente removida nº ' || v_numero,
    telefone = null, whatsapp = null, email = null, endereco = null, observacoes = null,
    aniversario_dia = null, aniversario_mes = null, aniversario_ano = null,
    aceita_mensagens = false, ativo = false, anonimizado_em = now(), atualizado_em = now()
  where id = p_cliente;

  update public.vendas set observacoes = null where cliente_id = p_cliente;

  update public.auditoria set antes = privado.sem_dados_pessoais(antes), depois = privado.sem_dados_pessoais(depois)
  where entidade = 'clientes' and (entidade_id = p_cliente
     or antes::text like '%' || v_id || '%' or depois::text like '%' || v_id || '%');

  update public.importacao_linhas set original = '{}'::jsonb, dados = privado.sem_dados_pessoais(dados)
  where registro_criado_id = p_cliente or registro_existente_id = p_cliente;

  update privado.operacoes set resultado = null, resumo_entrada = 'anonimizado'
  where chave <> p_chave and resultado::text like '%' || v_id || '%';

  perform privado.auditar(v_perfil, 'cliente.anonimizado', 'clientes', p_cliente, null,
    jsonb_build_object('numero', v_numero));

  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_cliente, 'numero', v_numero));
end $$;
revoke all on function public.anonimizar_cliente(uuid, uuid) from public, anon;
grant execute on function public.anonimizar_cliente(uuid, uuid) to authenticated;

-- ============ DIAGNÓSTICO COMPLETO (18.6) ============
create function public.diagnostico_fotos() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.exigir_perfil('suporte');
  if to_regclass('storage.objects') is null then
    return jsonb_build_object('arquivos', 0, 'bytes', 0);
  end if;
  execute $q$select jsonb_build_object('arquivos', count(*),
      'bytes', coalesce(sum((metadata->>'size')::bigint), 0))
    from storage.objects where bucket_id = 'produtos'$q$ into v;
  return v;
end $$;
revoke all on function public.diagnostico_fotos() from public, anon;
grant execute on function public.diagnostico_fotos() to authenticated;
