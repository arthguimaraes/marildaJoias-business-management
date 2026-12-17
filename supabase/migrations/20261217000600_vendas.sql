-- Fase 2 · Vendas e A receber: RF-04, RF-05, RF-17, RF-21 a RF-37, RF-40 (sem devolução e troca, da Fase 5).
-- Contrato de registrar_venda: 11.5. Regras: 10.2 e 10.3. Os gatilhos de 11.3 conferem tudo no fim de cada transação.

-- ============ APOIO ============

create function privado.credito_disponivel(p_cliente uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(valor), 0)::bigint from public.creditos_cliente where cliente_id = p_cliente
$$;

-- arredondar(a ÷ b), meio para cima, só para positivos (10.3; igual a arredondarDivisao da interface).
create function privado.arredondar_divisao(a numeric, b numeric) returns bigint
language sql immutable set search_path = '' as $$
  select floor((2 * a + b) / (2 * b))::bigint
$$;

-- Rateio do desconto (10.3): proporcional, para baixo; centavos restantes aos itens de maior valor, um a cada.
-- Empate: o que vem primeiro.
create function privado.ratear_desconto(p_totais bigint[], p_desconto bigint) returns bigint[]
language plpgsql immutable set search_path = '' as $$
declare v_total bigint := 0; v_partes bigint[] := '{}'; v_sobra bigint; i int; r record;
begin
  for i in 1 .. coalesce(array_length(p_totais, 1), 0) loop v_total := v_total + p_totais[i]; end loop;
  if p_desconto < 0 or p_desconto > v_total then raise exception 'DESCONTO_INVALIDO' using errcode = 'P0001'; end if;
  for i in 1 .. coalesce(array_length(p_totais, 1), 0) loop
    v_partes := v_partes || (case when p_desconto = 0 then 0 else floor(p_totais[i]::numeric * p_desconto / v_total)::bigint end);
  end loop;
  v_sobra := p_desconto;
  for i in 1 .. coalesce(array_length(v_partes, 1), 0) loop v_sobra := v_sobra - v_partes[i]; end loop;
  for r in select o as idx from unnest(p_totais) with ordinality t(v, o) order by v desc, o loop
    exit when v_sobra = 0;
    v_partes[r.idx] := v_partes[r.idx] + 1;
    v_sobra := v_sobra - 1;
  end loop;
  return v_partes;
end $$;

-- Trava cliente(s) e vendas na ordem de 11.4, item 5: cliente → vendas por id → produtos por id.
create function privado.travar_clientes(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  select 1 from public.clientes where id = any(p_ids) order by id for update
$$;

-- ============ GRAVAR VENDA (11.5) ============
-- Núcleo de registrar_venda e corrigir_venda. Quem chama já validou o acesso e a chave.
create function privado.gravar_venda(p_perfil uuid, p jsonb, p_substitui uuid, p_data_forcada date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hoje date := privado.hoje();
  v_data date;
  v_cliente uuid := nullif(p ->> 'cliente_id', '')::uuid;
  v_itens jsonb := coalesce(p -> 'itens', '[]'::jsonb);
  v_recs jsonb := coalesce(p -> 'recebimentos', '[]'::jsonb);
  v_futuras jsonb := coalesce(p -> 'parcelas_futuras', '[]'::jsonb);
  v_n int := jsonb_array_length(coalesce(p -> 'itens', '[]'::jsonb));
  v_totais bigint[] := '{}'; v_partes bigint[];
  v_subtotal bigint := 0; v_desconto bigint := 0; v_total bigint;
  v_soma_recs bigint := 0; v_soma_futuras bigint := 0; v_uso_credito bigint := 0;
  v_venda uuid; v_numero bigint; v_item uuid;
  v_falta jsonb := '[]'::jsonb;
  it jsonb; r record; f record; i int; v_q int; v_preco bigint; v_prod public.produtos; v_forma public.formas_pagamento;
  v_rec uuid; v_data_rec date; v_parc int;
begin
  -- 2. Validar
  if jsonb_typeof(v_itens) <> 'array' or v_n < 1 or v_n > 100 then raise exception 'ITENS_INVALIDOS' using errcode = 'P0001'; end if;
  begin
    v_data := coalesce(p_data_forcada, nullif(p ->> 'data_venda', '')::date, v_hoje);
  exception when others then raise exception 'DATA_INVALIDA' using errcode = 'P0001';
  end;
  if v_data > v_hoje then raise exception 'DATA_FUTURA' using errcode = 'P0001'; end if;
  for i in 0 .. v_n - 1 loop
    it := v_itens -> i;
    v_q := (it ->> 'quantidade')::int;
    v_preco := (it ->> 'preco_unitario')::bigint;
    if v_q is null or v_q < 1 or v_q > 9999 then raise exception 'QUANTIDADE_INVALIDA' using errcode = 'P0001'; end if;
    if v_preco is null or v_preco < 0 then raise exception 'PRECO_INVALIDO' using errcode = 'P0001'; end if;
    if nullif(it ->> 'produto_id', '') is null and coalesce(length(trim(it ->> 'descricao')), 0) not between 1 and 120 then
      raise exception 'DESCRICAO_OBRIGATORIA' using errcode = 'P0001';
    end if;
    v_totais := v_totais || (v_q * v_preco);
    v_subtotal := v_subtotal + v_q * v_preco;
  end loop;

  -- 3. Travar cliente e produtos (vendas já travadas por quem chama, quando houver)
  if v_cliente is not null then
    perform privado.travar_clientes(array[v_cliente]);
    if not exists (select 1 from public.clientes where id = v_cliente and anonimizado_em is null) then
      raise exception 'CLIENTE_INVALIDO' using errcode = 'P0001';
    end if;
  end if;
  perform 1 from public.produtos
   where id in (select (x ->> 'produto_id')::uuid from jsonb_array_elements(v_itens) x where nullif(x ->> 'produto_id', '') is not null)
   order by id for update;

  -- 4. Desconto, rateio e total
  if p -> 'desconto' is not null and jsonb_typeof(p -> 'desconto') = 'object' then
    if p -> 'desconto' ->> 'tipo' = 'percentual' then
      if (p -> 'desconto' ->> 'pontos_base')::int not between 0 and 10000 then raise exception 'DESCONTO_INVALIDO' using errcode = 'P0001'; end if;
      v_desconto := privado.arredondar_divisao(v_subtotal::numeric * (p -> 'desconto' ->> 'pontos_base')::int, 10000);
    elsif p -> 'desconto' ->> 'tipo' = 'valor' then
      v_desconto := coalesce((p -> 'desconto' ->> 'valor')::bigint, 0);
    else
      raise exception 'DESCONTO_INVALIDO' using errcode = 'P0001';
    end if;
  end if;
  if v_desconto < 0 or v_desconto > v_subtotal then raise exception 'DESCONTO_INVALIDO' using errcode = 'P0001'; end if;
  v_partes := privado.ratear_desconto(v_totais, v_desconto);
  v_total := v_subtotal - v_desconto;
  if (p ->> 'total_esperado')::bigint is distinct from v_total then
    raise exception 'TOTAL_MUDOU' using errcode = 'P0001', detail = jsonb_build_object('total', v_total)::text;
  end if;

  -- 5. Estoque: soma as quantidades repetidas de cada produto (RN-03)
  for r in
    select (x ->> 'produto_id')::uuid as produto_id, sum((x ->> 'quantidade')::int) as pedido,
           bool_or(coalesce((x ->> 'aceitar_sem_estoque')::boolean, false)) as aceitar
      from jsonb_array_elements(v_itens) x where nullif(x ->> 'produto_id', '') is not null
     group by 1
  loop
    select * into v_prod from public.produtos where id = r.produto_id;
    if v_prod.id is null then raise exception 'PRODUTO_INVALIDO' using errcode = 'P0001'; end if;
    if not v_prod.ativo then raise exception 'PRODUTO_ARQUIVADO' using errcode = 'P0001'; end if;
    if v_prod.quantidade < r.pedido then
      if r.aceitar then
        insert into public.movimentos_estoque (produto_id, tipo, quantidade, motivo, criado_por, data)
        values (r.produto_id, 'ajuste', r.pedido - v_prod.quantidade, 'Confirmado na venda', p_perfil, v_hoje);
      else
        v_falta := v_falta || jsonb_build_object('produto_id', r.produto_id, 'nome', v_prod.nome, 'disponivel', v_prod.quantidade, 'pedido', r.pedido);
      end if;
    end if;
  end loop;
  if jsonb_array_length(v_falta) > 0 then
    raise exception 'SEM_ESTOQUE' using errcode = 'P0001', detail = v_falta::text;
  end if;

  -- 6. Pagamento fecha com o total; saldo exige cliente (RN-09)
  if jsonb_typeof(v_recs) <> 'array' or jsonb_typeof(v_futuras) <> 'array' or jsonb_array_length(v_futuras) > 24 then
    raise exception 'PAGAMENTO_INVALIDO' using errcode = 'P0001';
  end if;
  for f in select x from jsonb_array_elements(v_recs) x loop
    select * into v_forma from public.formas_pagamento where id = nullif(f.x ->> 'forma_pagamento_id', '')::uuid;
    if v_forma.id is null or (not v_forma.ativa and p_substitui is null) then raise exception 'FORMA_INVALIDA' using errcode = 'P0001'; end if;
    if coalesce((f.x ->> 'valor')::bigint, 0) <= 0 then raise exception 'PAGAMENTO_INVALIDO' using errcode = 'P0001'; end if;
    v_parc := (f.x ->> 'parcelas_cartao')::int;
    if v_parc is not null and (v_forma.tipo <> 'credito' or v_parc not between 1 and 24) then raise exception 'PAGAMENTO_INVALIDO' using errcode = 'P0001'; end if;
    v_soma_recs := v_soma_recs + (f.x ->> 'valor')::bigint;
    if v_forma.tipo = 'credito_cliente' then v_uso_credito := v_uso_credito + (f.x ->> 'valor')::bigint; end if;
  end loop;
  for f in select x from jsonb_array_elements(v_futuras) x loop
    if coalesce((f.x ->> 'valor')::bigint, 0) <= 0 then raise exception 'PARCELAS_INVALIDAS' using errcode = 'P0001'; end if;
    if (f.x ->> 'vencimento')::date < v_data then raise exception 'VENCIMENTO_INVALIDO' using errcode = 'P0001'; end if;
    v_soma_futuras := v_soma_futuras + (f.x ->> 'valor')::bigint;
  end loop;
  if v_soma_recs + v_soma_futuras <> v_total then raise exception 'PAGAMENTO_NAO_FECHA' using errcode = 'P0001'; end if;
  if v_soma_futuras > 0 and v_cliente is null then raise exception 'CLIENTE_OBRIGATORIO' using errcode = 'P0001'; end if;
  if v_uso_credito > 0 then
    if v_cliente is null then raise exception 'CREDITO_SEM_CLIENTE' using errcode = 'P0001'; end if;
    if privado.credito_disponivel(v_cliente) < v_uso_credito then raise exception 'CREDITO_INSUFICIENTE' using errcode = 'P0001'; end if;  -- RN-30
  end if;

  -- 7. Gravar
  insert into public.vendas (cliente_id, data_venda, total, observacoes, substitui_venda_id, criado_por)
  values (v_cliente, v_data, v_total, nullif(trim(p ->> 'observacoes'), ''), p_substitui, p_perfil)
  returning id, numero into v_venda, v_numero;

  for i in 0 .. v_n - 1 loop
    it := v_itens -> i;
    if nullif(it ->> 'produto_id', '') is null then
      insert into public.venda_itens (venda_id, produto_id, descricao, categoria_id, quantidade, preco_unitario, custo_unitario, desconto)
      values (v_venda, null, trim(it ->> 'descricao'), null, (it ->> 'quantidade')::int, (it ->> 'preco_unitario')::bigint, null, v_partes[i + 1]);
    else
      select * into v_prod from public.produtos where id = (it ->> 'produto_id')::uuid;
      insert into public.venda_itens (venda_id, produto_id, descricao, categoria_id, quantidade, preco_unitario, custo_unitario, desconto)
      values (v_venda, v_prod.id, v_prod.nome, v_prod.categoria_id, (it ->> 'quantidade')::int, (it ->> 'preco_unitario')::bigint,
              v_prod.preco_custo, v_partes[i + 1])                      -- RN-06: fotografia
      returning id into v_item;
      insert into public.movimentos_estoque (produto_id, tipo, quantidade, custo_unitario, venda_item_id, criado_por, data)
      values (v_prod.id, 'venda', -(it ->> 'quantidade')::int, v_prod.preco_custo, v_item, p_perfil, v_data);
    end if;
  end loop;

  if v_soma_recs > 0 then
    insert into public.parcelas (venda_id, numero, vencimento, valor) values (v_venda, 0, v_data, v_soma_recs);
  end if;
  i := 1;
  for f in select x from jsonb_array_elements(v_futuras) x order by (x ->> 'vencimento')::date loop
    insert into public.parcelas (venda_id, numero, vencimento, valor)
    values (v_venda, i, (f.x ->> 'vencimento')::date, (f.x ->> 'valor')::bigint);
    i := i + 1;
  end loop;

  for f in select x from jsonb_array_elements(v_recs) x loop
    select * into v_forma from public.formas_pagamento where id = (f.x ->> 'forma_pagamento_id')::uuid;
    -- Data do recebimento: a da venda; na correção, a original do recebimento mantido (RN-16).
    v_data_rec := case when p_substitui is not null and nullif(f.x ->> 'data', '') is not null then (f.x ->> 'data')::date else v_data end;
    if v_data_rec > v_hoje then raise exception 'DATA_FUTURA' using errcode = 'P0001'; end if;
    insert into public.recebimentos (venda_id, natureza, valor, data, forma_pagamento_id, parcelas_cartao, taxa, criado_por)
    values (v_venda, 'recebimento', (f.x ->> 'valor')::bigint, v_data_rec, v_forma.id, (f.x ->> 'parcelas_cartao')::int,
            privado.arredondar_divisao((f.x ->> 'valor')::bigint::numeric * v_forma.taxa_pontos_base, 10000), p_perfil)
    returning id into v_rec;
    if v_forma.tipo = 'credito_cliente' then
      insert into public.creditos_cliente (cliente_id, valor, recebimento_id) values (v_cliente, -(f.x ->> 'valor')::bigint, v_rec);
    end if;
  end loop;

  -- 8. Resultado
  return (
    select jsonb_build_object('id', v.id, 'numero', v.numero, 'total', v.total, 'pago', v.pago, 'saldo', v.saldo,
      'data_venda', v.data_venda,
      'parcelas', coalesce((select jsonb_agg(jsonb_build_object('numero', numero, 'vencimento', vencimento, 'valor', valor) order by numero)
                              from public.parcelas where venda_id = v.id and numero > 0), '[]'::jsonb))
      from public.vendas_resumo v where v.id = v_venda);
end $$;

create function public.registrar_venda(p_chave uuid, p_venda jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'registrar_venda', p_venda);
  if v_salvo is not null then return v_salvo; end if;
  return privado.concluir_operacao(p_chave, privado.gravar_venda(v_perfil, p_venda, null, null));
end $$;

-- ============ CANCELAR (RN-04, RN-13, RN-14, RN-15) ============
-- p_modo: 'anular' (a venda não aconteceu: desfazer e corrigir), 'reembolso' (devolveu o dinheiro na forma p_forma)
-- ou 'credito' (ficou como crédito da cliente). Quem chama já travou cliente e venda.
create function privado.cancelar_interno(p_perfil uuid, p_venda uuid, p_modo text, p_forma uuid, p_motivo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.vendas_resumo; r record; v_forma public.formas_pagamento; v_rec uuid; v_antes jsonb;
begin
  select * into v from public.vendas_resumo where id = p_venda;
  if v.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if v.status = 'cancelada' then raise exception 'VENDA_JA_CANCELADA' using errcode = 'P0001'; end if;
  if exists (select 1 from public.devolucoes where venda_id = p_venda) then raise exception 'VENDA_COM_DEVOLUCAO' using errcode = 'P0001'; end if;
  v_antes := jsonb_build_object('status', v.status, 'total', v.total, 'pago', v.pago, 'saldo', v.saldo);

  -- Trava os produtos da venda na ordem e devolve ao estoque exatamente o que saiu, uma vez (RN-04).
  perform 1 from public.produtos where id in (select produto_id from public.venda_itens where venda_id = p_venda) order by id for update;
  insert into public.movimentos_estoque (produto_id, tipo, quantidade, custo_unitario, venda_item_id, motivo, criado_por)
  select i.produto_id, 'cancelamento_venda', i.quantidade, i.custo_unitario, i.id, 'Venda cancelada', p_perfil
    from public.venda_itens i where i.venda_id = p_venda and i.produto_id is not null;

  if p_modo = 'anular' then
    for r in select rc.*, fp.tipo from public.recebimentos rc join public.formas_pagamento fp on fp.id = rc.forma_pagamento_id
              where rc.venda_id = p_venda and rc.anulado_em is null loop
      update public.recebimentos set anulado_em = now(), anulado_por = p_perfil, motivo_anulacao = p_motivo where id = r.id;
      if r.tipo = 'credito_cliente' then  -- devolve o crédito que tinha sido usado
        insert into public.creditos_cliente (cliente_id, valor, recebimento_id)
        values (v.cliente_id, case r.natureza when 'recebimento' then r.valor else -r.valor end, r.id);
      end if;
    end loop;
  elsif v.pago > 0 then
    if p_modo = 'credito' then
      if v.cliente_id is null then raise exception 'CREDITO_SEM_CLIENTE' using errcode = 'P0001'; end if;
      select * into v_forma from public.formas_pagamento where tipo = 'credito_cliente';
    elsif p_modo = 'reembolso' then
      select * into v_forma from public.formas_pagamento where id = p_forma and tipo <> 'credito_cliente';
      if v_forma.id is null then raise exception 'FORMA_INVALIDA' using errcode = 'P0001'; end if;
    else
      raise exception 'DESTINO_OBRIGATORIO' using errcode = 'P0001';
    end if;
    insert into public.recebimentos (venda_id, natureza, valor, data, forma_pagamento_id, criado_por)
    values (p_venda, 'reembolso', v.pago, privado.hoje(), v_forma.id, p_perfil) returning id into v_rec;
    if p_modo = 'credito' then
      insert into public.creditos_cliente (cliente_id, valor, recebimento_id) values (v.cliente_id, v.pago, v_rec);
    end if;
  end if;

  update public.vendas set status = 'cancelada', cancelada_em = now(), cancelada_por = p_perfil, motivo_cancelamento = p_motivo
   where id = p_venda;
  perform privado.auditar(p_perfil, 'venda.cancelada', 'vendas', p_venda, v_antes,
    jsonb_build_object('status', 'cancelada', 'modo', p_modo, 'motivo', p_motivo));
  return jsonb_build_object('id', p_venda, 'numero', v.numero, 'devolvido', case when p_modo in ('reembolso', 'credito') then v.pago else 0 end, 'modo', p_modo);
end $$;

create function privado.travar_venda(p_venda uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_cliente uuid;
begin
  select cliente_id into v_cliente from public.vendas where id = p_venda;
  if not found then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if v_cliente is not null then perform privado.travar_clientes(array[v_cliente]); end if;
  perform 1 from public.vendas where id = p_venda for update;
  return v_cliente;
end $$;

-- p_destino: {"tipo": "devolver", "forma_pagamento_id": "..."} ou {"tipo": "credito"}. Sem valor pago, é ignorado.
create function public.cancelar_venda(p_chave uuid, p_venda uuid, p_motivo text, p_destino jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_modo text;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'cancelar_venda', jsonb_build_object('v', p_venda, 'm', p_motivo, 'd', p_destino));
  if v_salvo is not null then return v_salvo; end if;
  if nullif(trim(p_motivo), '') is null then raise exception 'MOTIVO_OBRIGATORIO' using errcode = 'P0001'; end if;
  perform privado.travar_venda(p_venda);
  v_modo := case p_destino ->> 'tipo' when 'devolver' then 'reembolso' when 'credito' then 'credito' else null end;
  return privado.concluir_operacao(p_chave,
    privado.cancelar_interno(v_perfil, p_venda, v_modo, nullif(p_destino ->> 'forma_pagamento_id', '')::uuid, trim(p_motivo)));
end $$;

-- Desfazer a venda recém-registrada (RF-29): até 1 hora depois, como se não tivesse acontecido.
create function public.desfazer_venda(p_chave uuid, p_venda uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'desfazer_venda', jsonb_build_object('v', p_venda));
  if v_salvo is not null then return v_salvo; end if;
  perform privado.travar_venda(p_venda);
  if not exists (select 1 from public.vendas where id = p_venda and tipo = 'venda' and criado_em > now() - interval '1 hour') then
    raise exception 'PRAZO_DESFAZER_PASSOU' using errcode = 'P0001';
  end if;
  return privado.concluir_operacao(p_chave, privado.cancelar_interno(v_perfil, p_venda, 'anular', null, 'Desfeita logo depois de registrar'));
end $$;

-- ============ CORRIGIR (RN-16, RF-30) ============
create function public.corrigir_venda(p_chave uuid, p_venda_antiga uuid, p_venda jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antiga public.vendas; v_nova jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'corrigir_venda', jsonb_build_object('a', p_venda_antiga, 'v', p_venda));
  if v_salvo is not null then return v_salvo; end if;
  select * into v_antiga from public.vendas where id = p_venda_antiga;
  if v_antiga.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if v_antiga.tipo <> 'venda' then raise exception 'NAO_E_VENDA' using errcode = 'P0001'; end if;
  -- Ordem de travas: clientes (antiga e nova, por id) → venda antiga → produtos (de ambas, por id).
  perform privado.travar_clientes(array_remove(array[v_antiga.cliente_id, nullif(p_venda ->> 'cliente_id', '')::uuid], null));
  perform 1 from public.vendas where id = p_venda_antiga for update;
  perform 1 from public.produtos
   where id in (select produto_id from public.venda_itens where venda_id = p_venda_antiga
                union select (x ->> 'produto_id')::uuid from jsonb_array_elements(coalesce(p_venda -> 'itens', '[]'::jsonb)) x
                       where nullif(x ->> 'produto_id', '') is not null)
   order by id for update;
  perform privado.cancelar_interno(v_perfil, p_venda_antiga, 'anular', null, 'Correção');
  v_nova := privado.gravar_venda(v_perfil, p_venda, p_venda_antiga, v_antiga.data_venda);
  update public.vendas set motivo_cancelamento = 'Corrigida pela venda nº ' || (v_nova ->> 'numero') where id = p_venda_antiga;
  perform privado.auditar(v_perfil, 'venda.corrigida', 'vendas', p_venda_antiga,
    jsonb_build_object('numero', v_antiga.numero, 'total', v_antiga.total), jsonb_build_object('nova', v_nova ->> 'id', 'numero', v_nova ->> 'numero', 'total', v_nova ->> 'total'));
  return privado.concluir_operacao(p_chave, v_nova);
end $$;

-- ============ EDITAR, VENCIMENTOS ============
create function public.editar_venda(p_chave uuid, p_venda uuid, p_observacoes text, p_cliente uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v public.vendas_resumo;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'editar_venda', jsonb_build_object('v', p_venda, 'o', p_observacoes, 'c', p_cliente));
  if v_salvo is not null then return v_salvo; end if;
  select * into v from public.vendas_resumo where id = p_venda;
  if v.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  perform privado.travar_clientes(array_remove(array[v.cliente_id, p_cliente], null));
  perform 1 from public.vendas where id = p_venda for update;
  if p_cliente is distinct from v.cliente_id then
    if exists (select 1 from public.recebimentos rc join public.formas_pagamento fp on fp.id = rc.forma_pagamento_id
                where rc.venda_id = p_venda and fp.tipo = 'credito_cliente') then
      raise exception 'CLIENTE_COM_CREDITO' using errcode = 'P0001';
    end if;
    if p_cliente is null and (v.saldo > 0 or v.tipo = 'saldo_anterior') then raise exception 'CLIENTE_OBRIGATORIO' using errcode = 'P0001'; end if;
    if p_cliente is not null and not exists (select 1 from public.clientes where id = p_cliente and anonimizado_em is null) then
      raise exception 'CLIENTE_INVALIDO' using errcode = 'P0001';
    end if;
  end if;
  update public.vendas set observacoes = nullif(trim(p_observacoes), ''), cliente_id = p_cliente where id = p_venda;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_venda));
end $$;

-- Novas datas e valores para o que falta pagar (RF-36). p_parcelas: [{vencimento, valor}], soma = saldo.
-- Parcelas já quitadas ficam; a parte paga de uma parcela pela metade vira uma parcela quitada com a data original.
create function public.alterar_vencimentos(p_chave uuid, p_venda uuid, p_parcelas jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v public.vendas_resumo; v_soma bigint := 0; v_ultima date;
  v_numero int; f record; r record; v_antes jsonb; v_ficam jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'alterar_vencimentos', jsonb_build_object('v', p_venda, 'p', p_parcelas));
  if v_salvo is not null then return v_salvo; end if;
  perform privado.travar_venda(p_venda);
  select * into v from public.vendas_resumo where id = p_venda;
  if v.status = 'cancelada' then raise exception 'VENDA_CANCELADA' using errcode = 'P0001'; end if;
  if v.saldo <= 0 then raise exception 'NADA_A_RECEBER' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_parcelas) <> 'array' or jsonb_array_length(p_parcelas) not between 1 and 24 then
    raise exception 'PARCELAS_INVALIDAS' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object('numero', numero, 'vencimento', vencimento, 'valor', valor, 'pendente', pendente) order by vencimento, numero)
    into v_antes from public.parcelas_situacao where venda_id = p_venda;

  -- Fica: o que está quitado, e a parte paga das parcelas pela metade, com a data original.
  select coalesce(jsonb_agg(jsonb_build_object('vencimento', s.vencimento, 'valor', s.valor - s.pendente) order by s.vencimento, s.numero), '[]'::jsonb),
         max(s.vencimento)
    into v_ficam, v_ultima
    from public.parcelas_situacao s where s.venda_id = p_venda and s.valor - s.pendente > 0;

  for f in select x from jsonb_array_elements(p_parcelas) x loop
    if coalesce((f.x ->> 'valor')::bigint, 0) <= 0 then raise exception 'PARCELAS_INVALIDAS' using errcode = 'P0001'; end if;
    if (f.x ->> 'vencimento')::date < greatest(v.data_venda, coalesce(v_ultima, v.data_venda)) then
      raise exception 'VENCIMENTO_INVALIDO' using errcode = 'P0001';
    end if;
    v_soma := v_soma + (f.x ->> 'valor')::bigint;
  end loop;
  if v_soma <> v.saldo then raise exception 'SOMA_DIFERENTE' using errcode = 'P0001', detail = jsonb_build_object('saldo', v.saldo)::text; end if;

  delete from public.parcelas where venda_id = p_venda;
  v_numero := 0;
  for r in select (x ->> 'vencimento')::date as vencimento, (x ->> 'valor')::bigint as valor from jsonb_array_elements(v_ficam) x loop
    insert into public.parcelas (venda_id, numero, vencimento, valor) values (p_venda, v_numero, r.vencimento, r.valor);
    v_numero := v_numero + 1;
  end loop;
  for f in select x from jsonb_array_elements(p_parcelas) x order by (x ->> 'vencimento')::date loop
    insert into public.parcelas (venda_id, numero, vencimento, valor) values (p_venda, greatest(v_numero, 1), (f.x ->> 'vencimento')::date, (f.x ->> 'valor')::bigint);
    v_numero := greatest(v_numero, 1) + 1;
  end loop;
  perform privado.auditar(v_perfil, 'venda.vencimentos_alterados', 'vendas', p_venda, v_antes, p_parcelas);
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_venda));
end $$;

-- ============ RECEBER (RF-32, RN-10, RN-11, RN-30) ============
-- Distribui da parcela que vence antes para a que vence depois, entre as vendas da cliente (ou só p_venda).
create function public.registrar_recebimento(p_chave uuid, p_cliente uuid, p_venda uuid, p_valor bigint, p_forma uuid,
  p_data date default null, p_parcelas_cartao int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_cliente uuid := p_cliente; v_saldo bigint; v_forma public.formas_pagamento;
  v_data date := coalesce(p_data, privado.hoje()); v_resta bigint := p_valor; v_grupo uuid := gen_random_uuid(); r record; v_rec uuid;
  v_dist jsonb := '[]'::jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'registrar_recebimento', jsonb_build_object('c', p_cliente, 'v', p_venda, 'x', p_valor,
    'f', p_forma, 'd', p_data, 'p', p_parcelas_cartao));
  if v_salvo is not null then return v_salvo; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'VALOR_INVALIDO' using errcode = 'P0001'; end if;
  if v_data > privado.hoje() then raise exception 'DATA_FUTURA' using errcode = 'P0001'; end if;
  if p_venda is not null then
    select cliente_id into v_cliente from public.vendas where id = p_venda;
    if not found then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  end if;
  if v_cliente is null then raise exception 'CLIENTE_OBRIGATORIO' using errcode = 'P0001'; end if;
  perform privado.travar_clientes(array[v_cliente]);
  perform 1 from public.vendas where cliente_id = v_cliente order by id for update;

  select * into v_forma from public.formas_pagamento where id = p_forma and ativa;
  if v_forma.id is null then raise exception 'FORMA_INVALIDA' using errcode = 'P0001'; end if;
  if p_parcelas_cartao is not null and (v_forma.tipo <> 'credito' or p_parcelas_cartao not between 1 and 24) then
    raise exception 'PAGAMENTO_INVALIDO' using errcode = 'P0001';
  end if;
  select coalesce(sum(saldo), 0) into v_saldo from public.vendas_resumo
   where cliente_id = v_cliente and status = 'concluida' and (p_venda is null or id = p_venda);
  if p_valor > v_saldo then  -- RN-11
    raise exception 'VALOR_ACIMA_DO_SALDO' using errcode = 'P0001', detail = jsonb_build_object('saldo', v_saldo)::text;
  end if;
  if v_forma.tipo = 'credito_cliente' and privado.credito_disponivel(v_cliente) < p_valor then
    raise exception 'CREDITO_INSUFICIENTE' using errcode = 'P0001';
  end if;

  for r in
    select s.venda_id, sum(s.pendente) as pendente, min(s.vencimento) as primeiro, min(v.numero) as numero
      from public.parcelas_situacao s join public.vendas v on v.id = s.venda_id
     where s.cliente_id = v_cliente and s.pendente > 0 and v.status = 'concluida' and (p_venda is null or s.venda_id = p_venda)
     group by s.venda_id order by min(s.vencimento), min(v.numero)
  loop
    exit when v_resta = 0;
    insert into public.recebimentos (venda_id, natureza, valor, data, forma_pagamento_id, parcelas_cartao, taxa, grupo_id, criado_por)
    values (r.venda_id, 'recebimento', least(v_resta, r.pendente), v_data, v_forma.id, p_parcelas_cartao,
            privado.arredondar_divisao(least(v_resta, r.pendente)::numeric * v_forma.taxa_pontos_base, 10000), v_grupo, v_perfil)
    returning id into v_rec;
    if v_forma.tipo = 'credito_cliente' then
      insert into public.creditos_cliente (cliente_id, valor, recebimento_id) values (v_cliente, -least(v_resta, r.pendente), v_rec);
    end if;
    v_dist := v_dist || jsonb_build_object('venda_id', r.venda_id, 'numero', r.numero, 'valor', least(v_resta, r.pendente));
    v_resta := v_resta - least(v_resta, r.pendente);
  end loop;
  return privado.concluir_operacao(p_chave, jsonb_build_object('grupo_id', v_grupo, 'distribuicao', v_dist, 'saldo_restante', v_saldo - p_valor));
end $$;

-- Anula o pagamento inteiro (todas as vendas que ele quitou), com motivo (RF-33, RN-27, RN-28).
create function public.anular_recebimento(p_chave uuid, p_recebimento uuid, p_motivo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_alvo public.recebimentos; v_cliente uuid; r record; v_ids uuid[] := '{}';
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'anular_recebimento', jsonb_build_object('r', p_recebimento, 'm', p_motivo));
  if v_salvo is not null then return v_salvo; end if;
  if nullif(trim(p_motivo), '') is null then raise exception 'MOTIVO_OBRIGATORIO' using errcode = 'P0001'; end if;
  select * into v_alvo from public.recebimentos where id = p_recebimento;
  if v_alvo.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  select cliente_id into v_cliente from public.vendas where id = v_alvo.venda_id;
  if v_cliente is not null then perform privado.travar_clientes(array[v_cliente]); end if;
  perform 1 from public.vendas where id in (select venda_id from public.recebimentos
    where id = p_recebimento or (v_alvo.grupo_id is not null and grupo_id = v_alvo.grupo_id)) order by id for update;

  for r in select rc.*, fp.tipo, v.status, v.cliente_id from public.recebimentos rc
             join public.formas_pagamento fp on fp.id = rc.forma_pagamento_id join public.vendas v on v.id = rc.venda_id
            where rc.id = p_recebimento or (v_alvo.grupo_id is not null and rc.grupo_id = v_alvo.grupo_id) loop
    if r.anulado_em is not null then raise exception 'JA_ANULADO' using errcode = 'P0001'; end if;
    if r.natureza <> 'recebimento' then raise exception 'NAO_E_RECEBIMENTO' using errcode = 'P0001'; end if;
    if r.status = 'cancelada' then raise exception 'VENDA_CANCELADA' using errcode = 'P0001'; end if;
    if r.cliente_id is null then raise exception 'CLIENTE_OBRIGATORIO' using errcode = 'P0001'; end if;  -- sem cliente, não pode ficar devendo (RN-09)
    update public.recebimentos set anulado_em = now(), anulado_por = v_perfil, motivo_anulacao = trim(p_motivo) where id = r.id;
    if r.tipo = 'credito_cliente' then
      insert into public.creditos_cliente (cliente_id, valor, recebimento_id) values (r.cliente_id, r.valor, r.id);
    end if;
    perform privado.auditar(v_perfil, 'recebimento.anulado', 'recebimentos', r.id,
      jsonb_build_object('valor', r.valor, 'venda_id', r.venda_id, 'data', r.data), jsonb_build_object('motivo', trim(p_motivo)));
    v_ids := v_ids || r.id;
  end loop;
  return privado.concluir_operacao(p_chave, jsonb_build_object('anulados', to_jsonb(v_ids)));
end $$;

-- Dívida antiga, da agenda (RF-35, RN-17). p_parcelas: [{vencimento, valor}], soma = p_valor.
create function public.registrar_saldo_anterior(p_chave uuid, p_cliente uuid, p_valor bigint, p_data date, p_parcelas jsonb,
  p_observacoes text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_venda uuid; v_numero bigint; v_soma bigint := 0; f record; i int := 1;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'registrar_saldo_anterior', jsonb_build_object('c', p_cliente, 'v', p_valor,
    'd', p_data, 'p', p_parcelas, 'o', p_observacoes));
  if v_salvo is not null then return v_salvo; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'VALOR_INVALIDO' using errcode = 'P0001'; end if;
  if p_data is null or p_data > privado.hoje() then raise exception 'DATA_FUTURA' using errcode = 'P0001'; end if;
  perform privado.travar_clientes(array[p_cliente]);
  if not exists (select 1 from public.clientes where id = p_cliente and anonimizado_em is null) then raise exception 'CLIENTE_INVALIDO' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_parcelas) <> 'array' or jsonb_array_length(p_parcelas) not between 1 and 24 then raise exception 'PARCELAS_INVALIDAS' using errcode = 'P0001'; end if;
  for f in select x from jsonb_array_elements(p_parcelas) x loop
    if coalesce((f.x ->> 'valor')::bigint, 0) <= 0 then raise exception 'PARCELAS_INVALIDAS' using errcode = 'P0001'; end if;
    v_soma := v_soma + (f.x ->> 'valor')::bigint;
  end loop;
  if v_soma <> p_valor then raise exception 'SOMA_DIFERENTE' using errcode = 'P0001'; end if;
  insert into public.vendas (tipo, cliente_id, data_venda, total, observacoes, criado_por)
  values ('saldo_anterior', p_cliente, p_data, p_valor, nullif(trim(p_observacoes), ''), v_perfil) returning id, numero into v_venda, v_numero;
  for f in select x from jsonb_array_elements(p_parcelas) x order by (x ->> 'vencimento')::date loop
    insert into public.parcelas (venda_id, numero, vencimento, valor) values (v_venda, i, (f.x ->> 'vencimento')::date, (f.x ->> 'valor')::bigint);
    i := i + 1;
  end loop;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_venda, 'numero', v_numero));
end $$;

-- ============ AJUSTES: FORMAS DE PAGAMENTO E LOJA ============
create function public.salvar_forma_pagamento(p_chave uuid, p_dados jsonb, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antes public.formas_pagamento; v_id uuid;
  v_nome text := privado.texto(p_dados, 'nome'); v_tipo text := p_dados ->> 'tipo';
  v_taxa int := coalesce((p_dados ->> 'taxa_pontos_base')::int, 0); v_ativa boolean := coalesce((p_dados ->> 'ativa')::boolean, true);
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_forma_pagamento', jsonb_build_object('d', p_dados, 'id', p_id));
  if v_salvo is not null then return v_salvo; end if;
  if v_nome is null or length(v_nome) > 40 then raise exception 'NOME_INVALIDO' using errcode = 'P0001'; end if;
  if v_taxa not between 0 and 5000 then raise exception 'TAXA_INVALIDA' using errcode = 'P0001'; end if;
  if exists (select 1 from public.formas_pagamento where lower(nome) = lower(v_nome) and id is distinct from p_id) then
    raise exception 'FORMA_REPETIDA' using errcode = 'P0001';
  end if;
  if p_id is null then
    if v_tipo is null or v_tipo not in ('dinheiro', 'pix', 'credito', 'debito', 'outra') then raise exception 'TIPO_INVALIDO' using errcode = 'P0001'; end if;
    insert into public.formas_pagamento (nome, tipo, taxa_pontos_base, ordem, ativa)
    values (v_nome, v_tipo, v_taxa, coalesce((select max(ordem) from public.formas_pagamento where tipo <> 'credito_cliente'), 0) + 1, v_ativa)
    returning id into v_id;
  else
    select * into v_antes from public.formas_pagamento where id = p_id for update;
    if v_antes.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
    -- O crédito da cliente é do sistema: muda só o nome.
    update public.formas_pagamento set nome = v_nome,
      taxa_pontos_base = case when tipo = 'credito_cliente' then 0 else v_taxa end,
      ativa = case when tipo = 'credito_cliente' then true else v_ativa end
     where id = p_id returning id into v_id;
  end if;
  perform privado.auditar(v_perfil, 'forma_pagamento.salva', 'formas_pagamento', v_id, to_jsonb(v_antes),
    (select to_jsonb(f) from public.formas_pagamento f where id = v_id));  -- RN-28
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_id));
end $$;

create function public.salvar_configuracoes(p_chave uuid, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_alerta int := (p_dados ->> 'desconto_alerta_percentual')::int;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_configuracoes', p_dados);
  if v_salvo is not null then return v_salvo; end if;
  if privado.texto(p_dados, 'nome_negocio') is null or length(privado.texto(p_dados, 'nome_negocio')) > 60 then raise exception 'NOME_INVALIDO' using errcode = 'P0001'; end if;
  if v_alerta is null or v_alerta not between 1 and 100 then raise exception 'ALERTA_INVALIDO' using errcode = 'P0001'; end if;
  if privado.texto(p_dados, 'mensagem_cobranca') is null or privado.texto(p_dados, 'mensagem_comprovante') is null then
    raise exception 'MENSAGEM_VAZIA' using errcode = 'P0001';
  end if;
  update public.configuracoes set nome_negocio = privado.texto(p_dados, 'nome_negocio'),
    telefone_suporte = privado.texto(p_dados, 'telefone_suporte'), desconto_alerta_percentual = v_alerta,
    mensagem_cobranca = privado.texto(p_dados, 'mensagem_cobranca'), mensagem_comprovante = privado.texto(p_dados, 'mensagem_comprovante'),
    atualizado_em = now();
  return privado.concluir_operacao(p_chave, jsonb_build_object('ok', true));
end $$;

-- ============ LEITURAS ============

-- Situação de uma parcela em palavras é montada na tela; aqui, só os números.
create function privado.vendido(p_de date, p_ate date) returns table (valor bigint, quantidade bigint)
language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(total) from public.vendas where tipo = 'venda' and status = 'concluida' and data_venda between p_de and p_ate), 0)
        - coalesce((select sum(di.valor) from public.devolucoes d join public.devolucao_itens di on di.devolucao_id = d.id
                     join public.vendas v on v.id = d.venda_id where v.status = 'concluida' and d.data between p_de and p_ate), 0))::bigint,
         (select count(*) from public.vendas where tipo = 'venda' and status = 'concluida' and data_venda between p_de and p_ate)
$$;

-- Recebido (10.5): recebimentos − reembolsos, não anulados, pela data, exceto crédito da cliente.
create function privado.recebido(p_de date, p_ate date) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case r.natureza when 'recebimento' then r.valor else -r.valor end), 0)::bigint
    from public.recebimentos r join public.formas_pagamento f on f.id = r.forma_pagamento_id
   where r.anulado_em is null and f.tipo <> 'credito_cliente' and r.data between p_de and p_ate
$$;

-- Início em uma chamada (7.2, RF-04).
create function public.painel_inicial() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_hoje date := privado.hoje(); v_mes date := date_trunc('month', privado.hoje())::date; h record; m record;
begin
  perform privado.exigir_perfil();
  select * into h from privado.vendido(v_hoje, v_hoje);
  select * into m from privado.vendido(v_mes, v_hoje);
  return jsonb_build_object(
    'hoje', v_hoje,
    'vendido_hoje', jsonb_build_object('valor', h.valor, 'quantidade', h.quantidade),
    'vendido_mes', jsonb_build_object('valor', m.valor, 'quantidade', m.quantidade, 'recebido', privado.recebido(v_mes, v_hoje)),
    'a_receber', (select jsonb_build_object('total', coalesce(sum(pendente), 0), 'atrasado', coalesce(sum(pendente) filter (where vencimento < v_hoje), 0))
                    from public.parcelas_situacao s join public.vendas v on v.id = s.venda_id where v.status = 'concluida' and s.pendente > 0),
    'totais', jsonb_build_object('clientes', (select count(*) from public.clientes where ativo and anonimizado_em is null),
                                 'produtos', (select count(*) from public.produtos where ativo)),
    'receber_agora', coalesce((select jsonb_agg(x order by x.vencimento, x.numero) from (
        select s.venda_id, s.cliente_id, c.nome as cliente, s.vencimento, s.pendente as valor, v.numero
          from public.parcelas_situacao s join public.vendas v on v.id = s.venda_id join public.clientes c on c.id = s.cliente_id
         where v.status = 'concluida' and s.pendente > 0 and s.vencimento <= v_hoje + 7
         order by s.vencimento, v.numero limit 5) x), '[]'::jsonb),
    'ultimas_vendas', coalesce((select jsonb_agg(x order by x.criado_em desc) from (
        select v.id, v.numero, v.data_venda, v.criado_em, c.nome as cliente, v.total, v.saldo, v.status
          from public.vendas_resumo v left join public.clientes c on c.id = v.cliente_id
         where v.tipo = 'venda' order by v.criado_em desc limit 5) x), '[]'::jsonb),
    'avisos', jsonb_build_object(
      'acabando', (select count(*) from public.produtos where ativo and estoque_minimo is not null and quantidade > 0 and quantidade <= estoque_minimo),
      'acabou', (select count(*) from public.produtos where ativo and quantidade = 0)),
    'mais_vendidos', coalesce((select jsonb_agg(x order by x.quantidade desc, x.descricao) from (
        select i.produto_id, max(i.descricao) as descricao, sum(i.quantidade) as quantidade
          from public.venda_itens i join public.vendas v on v.id = i.venda_id
         where v.status = 'concluida' and v.data_venda between v_mes and v_hoje and i.produto_id is not null
         group by i.produto_id order by sum(i.quantidade) desc, max(i.descricao) limit 3) x), '[]'::jsonb),
    'tem_vendas', exists (select 1 from public.vendas));
end $$;

-- Lista de vendas (7.6, RF-31). p_filtro: {de, ate, texto, situacao: todas | falta_receber | canceladas}.
-- Cursor: (data_venda, numero) decrescente.
create function public.listar_vendas(p_filtro jsonb default '{}', p_cursor_data date default null, p_cursor_numero bigint default null,
  p_limite int default 30)
returns table (id uuid, numero bigint, data_venda date, criado_em timestamptz, cliente_id uuid, cliente text, total bigint,
               pago bigint, saldo bigint, status text, corrigida boolean, pecas text)
language plpgsql stable security definer set search_path = '' as $$
declare v_texto text := nullif(trim(p_filtro ->> 'texto'), ''); v_situacao text := coalesce(p_filtro ->> 'situacao', 'todas');
begin
  perform privado.exigir_perfil();
  return query
  select v.id, v.numero, v.data_venda, v.criado_em, v.cliente_id, c.nome, v.total, v.pago, v.saldo, v.status,
         exists (select 1 from public.vendas n where n.substitui_venda_id = v.id),
         (select string_agg(case when i.quantidade > 1 then i.quantidade || ' × ' else '' end || i.descricao, ', ' order by i.id)
            from public.venda_itens i where i.venda_id = v.id)
    from public.vendas_resumo v left join public.clientes c on c.id = v.cliente_id
   where v.tipo = 'venda'
     and (nullif(p_filtro ->> 'de', '') is null or v.data_venda >= (p_filtro ->> 'de')::date)
     and (nullif(p_filtro ->> 'ate', '') is null or v.data_venda <= (p_filtro ->> 'ate')::date)
     and case v_situacao when 'falta_receber' then v.status = 'concluida' and v.saldo > 0
                         when 'canceladas' then v.status = 'cancelada' else true end
     and (v_texto is null or v.numero::text = regexp_replace(v_texto, '^(n[ºo°]?\s*)', '', 'i')
          or privado.casa_busca(privado.normalizar(coalesce(c.nome, '')), v_texto)
          or exists (select 1 from public.venda_itens i where i.venda_id = v.id and privado.casa_busca(privado.normalizar(i.descricao), v_texto)))
     and (p_cursor_data is null or (v.data_venda, v.numero) < (p_cursor_data, p_cursor_numero))
   order by v.data_venda desc, v.numero desc
   limit least(greatest(coalesce(p_limite, 30), 1), 100);
end $$;

create function public.detalhe_venda(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.exigir_perfil();
  select to_jsonb(vr) || jsonb_build_object(
      'cliente', c.nome, 'cliente_telefone', coalesce(c.whatsapp, c.telefone),
      'credito_disponivel', case when vr.cliente_id is null then 0 else privado.credito_disponivel(vr.cliente_id) end,
      'corrigida_por', (select jsonb_build_object('id', n.id, 'numero', n.numero) from public.vendas n where n.substitui_venda_id = vr.id),
      'substitui', (select jsonb_build_object('id', a.id, 'numero', a.numero) from public.vendas a where a.id = vr.substitui_venda_id),
      'tem_devolucao', exists (select 1 from public.devolucoes d where d.venda_id = vr.id),
      'pode_desfazer', vr.tipo = 'venda' and vr.status = 'concluida' and vr.criado_em > now() - interval '1 hour',
      'itens', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'produto_id', i.produto_id, 'descricao', i.descricao,
          'quantidade', i.quantidade, 'preco_unitario', i.preco_unitario, 'desconto', i.desconto, 'total', i.total) order by i.id)
          from public.venda_itens i where i.venda_id = vr.id), '[]'::jsonb),
      'parcelas', coalesce((select jsonb_agg(jsonb_build_object('numero', s.numero, 'vencimento', s.vencimento, 'valor', s.valor, 'pendente', s.pendente)
          order by s.vencimento, s.numero) from public.parcelas_situacao s where s.venda_id = vr.id), '[]'::jsonb),
      'recebimentos', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'natureza', r.natureza, 'valor', r.valor, 'data', r.data,
          'forma', f.nome, 'forma_tipo', f.tipo, 'forma_pagamento_id', f.id, 'parcelas_cartao', r.parcelas_cartao, 'grupo_id', r.grupo_id,
          'outras_vendas', (select coalesce(jsonb_agg(o.numero order by o.numero), '[]'::jsonb) from public.recebimentos g join public.vendas o on o.id = g.venda_id
                              where r.grupo_id is not null and g.grupo_id = r.grupo_id and g.venda_id <> r.venda_id),
          'anulado_em', r.anulado_em, 'motivo_anulacao', r.motivo_anulacao) order by r.data, r.criado_em)
          from public.recebimentos r join public.formas_pagamento f on f.id = r.forma_pagamento_id where r.venda_id = vr.id), '[]'::jsonb))
    into v
    from public.vendas_resumo vr left join public.clientes c on c.id = vr.cliente_id
   where vr.id = p_id;
  if v is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  return v;
end $$;

-- A receber (7.7): parcelas em aberto, com o que falta de cada uma.
create function public.a_receber() returns table (venda_id uuid, numero bigint, tipo text, cliente_id uuid, cliente text,
  telefone text, numero_parcela int, vencimento date, pendente bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select s.venda_id, v.numero, v.tipo, s.cliente_id, c.nome, coalesce(c.whatsapp, c.telefone), s.numero, s.vencimento, s.pendente
    from public.parcelas_situacao s join public.vendas v on v.id = s.venda_id join public.clientes c on c.id = s.cliente_id
   where v.status = 'concluida' and s.pendente > 0
   order by s.vencimento, c.nome, v.numero, s.numero;
end $$;

-- Ficha completa (RF-17): dados, saldo, atrasado, crédito, o que falta pagar, compras e resumo.
create or replace function public.ficha_cliente(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; v_hoje date := privado.hoje();
begin
  perform privado.exigir_perfil();
  select to_jsonb(c) - 'busca' || jsonb_build_object(
      'saldo', privado.saldo_cliente(c.id),
      'atrasado', coalesce((select sum(s.pendente) from public.parcelas_situacao s join public.vendas v on v.id = s.venda_id
                             where s.cliente_id = c.id and v.status = 'concluida' and s.vencimento < v_hoje), 0),
      'credito', privado.credito_disponivel(c.id),
      'parcelas', coalesce((select jsonb_agg(jsonb_build_object('venda_id', s.venda_id, 'numero', v.numero, 'tipo', v.tipo,
          'numero_parcela', s.numero, 'vencimento', s.vencimento, 'valor', s.valor, 'pendente', s.pendente) order by s.vencimento, v.numero, s.numero)
          from public.parcelas_situacao s join public.vendas v on v.id = s.venda_id
         where s.cliente_id = c.id and v.status = 'concluida' and s.pendente > 0), '[]'::jsonb),
      'compras', coalesce((select jsonb_agg(x order by x.data_venda desc, x.numero desc) from (
          select v.id, v.numero, v.tipo, v.data_venda, v.total, v.saldo, v.status,
                 exists (select 1 from public.vendas n where n.substitui_venda_id = v.id) as corrigida,
                 (select string_agg(case when i.quantidade > 1 then i.quantidade || ' × ' else '' end || i.descricao, ', ' order by i.id)
                    from public.venda_itens i where i.venda_id = v.id) as pecas
            from public.vendas_resumo v where v.cliente_id = c.id order by v.data_venda desc, v.numero desc limit 10) x), '[]'::jsonb),
      'resumo', (select jsonb_build_object('total_comprado', coalesce(sum(v.efetivo), 0), 'quantidade', count(*), 'ultima_compra', max(v.data_venda))
                   from public.vendas_resumo v where v.cliente_id = c.id and v.tipo = 'venda' and v.status = 'concluida'))
    into v from public.clientes c where c.id = p_id and c.anonimizado_em is null;
  if v is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  return v;
end $$;

-- ============ ACESSO ============
revoke all on function privado.credito_disponivel(uuid), privado.arredondar_divisao(numeric, numeric),
  privado.ratear_desconto(bigint[], bigint), privado.travar_clientes(uuid[]), privado.gravar_venda(uuid, jsonb, uuid, date),
  privado.cancelar_interno(uuid, uuid, text, uuid, text), privado.travar_venda(uuid), privado.vendido(date, date), privado.recebido(date, date)
  from public, anon, authenticated;

revoke all on function public.registrar_venda(uuid, jsonb), public.cancelar_venda(uuid, uuid, text, jsonb), public.desfazer_venda(uuid, uuid),
  public.corrigir_venda(uuid, uuid, jsonb), public.editar_venda(uuid, uuid, text, uuid), public.alterar_vencimentos(uuid, uuid, jsonb),
  public.registrar_recebimento(uuid, uuid, uuid, bigint, uuid, date, int), public.anular_recebimento(uuid, uuid, text),
  public.registrar_saldo_anterior(uuid, uuid, bigint, date, jsonb, text), public.salvar_forma_pagamento(uuid, jsonb, uuid),
  public.salvar_configuracoes(uuid, jsonb), public.painel_inicial(), public.listar_vendas(jsonb, date, bigint, int),
  public.detalhe_venda(uuid), public.a_receber(), public.ficha_cliente(uuid)
  from public, anon;
grant execute on function public.registrar_venda(uuid, jsonb), public.cancelar_venda(uuid, uuid, text, jsonb), public.desfazer_venda(uuid, uuid),
  public.corrigir_venda(uuid, uuid, jsonb), public.editar_venda(uuid, uuid, text, uuid), public.alterar_vencimentos(uuid, uuid, jsonb),
  public.registrar_recebimento(uuid, uuid, uuid, bigint, uuid, date, int), public.anular_recebimento(uuid, uuid, text),
  public.registrar_saldo_anterior(uuid, uuid, bigint, date, jsonb, text), public.salvar_forma_pagamento(uuid, jsonb, uuid),
  public.salvar_configuracoes(uuid, jsonb), public.painel_inicial(), public.listar_vendas(jsonb, date, bigint, int),
  public.detalhe_venda(uuid), public.a_receber(), public.ficha_cliente(uuid)
  to authenticated;
