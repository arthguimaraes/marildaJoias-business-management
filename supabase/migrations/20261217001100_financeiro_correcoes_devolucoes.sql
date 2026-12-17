-- Fase 5, correções: a migração 001000 já foi aplicada e não é editada (regra do projeto).
-- Aqui: lançamentos com vencimento futuro e auditoria na criação, resumo conforme 10.5 e RN-19 a RN-23,
-- relatórios com devoluções descontadas, devolução e troca (RF-38, RF-39, 7.6) e aniversariantes (RF-20).

-- ============ LANCAMENTOS (RF-48) ============
-- Conta a pagar tem vencimento futuro; só o pagamento não pode ser futuro. A tabela não tem atualizado_em.
create or replace function public.salvar_lancamento(p_chave uuid, p_dados jsonb, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antes public.lancamentos; v_id uuid;
  v_tipo text := p_dados ->> 'tipo';
  v_categoria text := p_dados ->> 'categoria';
  v_descricao text := privado.texto(p_dados, 'descricao');
  v_valor bigint; v_vencimento date; v_pago_em date; v_fornecedor uuid;
  v_observacoes text := privado.texto(p_dados, 'observacoes');
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_lancamento', jsonb_build_object('d', p_dados, 'id', p_id));
  if v_salvo is not null then return v_salvo; end if;

  begin
    v_valor := (p_dados ->> 'valor')::bigint;
  exception when others then raise exception 'VALOR_INVALIDO' using errcode = 'P0001';
  end;
  begin
    v_vencimento := nullif(p_dados ->> 'vencimento', '')::date;
    v_pago_em := nullif(p_dados ->> 'pago_em', '')::date;
  exception when others then raise exception 'DATA_INVALIDA' using errcode = 'P0001';
  end;
  begin
    v_fornecedor := nullif(p_dados ->> 'fornecedor_id', '')::uuid;
  exception when others then raise exception 'FORNECEDOR_INVALIDO' using errcode = 'P0001';
  end;

  if v_tipo is null or v_tipo not in ('despesa', 'receita') then raise exception 'TIPO_INVALIDO' using errcode = 'P0001'; end if;
  if v_categoria is null or v_categoria not in ('mercadoria', 'embalagem', 'transporte', 'aluguel', 'contas',
                         'divulgacao', 'conserto', 'impostos', 'outros') then raise exception 'CATEGORIA_INVALIDA' using errcode = 'P0001'; end if;
  if v_descricao is null or length(v_descricao) > 120 then raise exception 'DESCRICAO_INVALIDA' using errcode = 'P0001'; end if;
  if v_valor is null or v_valor <= 0 then raise exception 'VALOR_INVALIDO' using errcode = 'P0001'; end if;
  if v_vencimento is null then raise exception 'VENCIMENTO_INVALIDO' using errcode = 'P0001'; end if;
  if v_pago_em is not null and v_pago_em > privado.hoje() then raise exception 'PAGAMENTO_FUTURO' using errcode = 'P0001'; end if;
  if v_fornecedor is not null and not exists (select 1 from public.fornecedores where id = v_fornecedor) then
    raise exception 'FORNECEDOR_INVALIDO' using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into public.lancamentos (tipo, categoria, descricao, valor, vencimento, pago_em, fornecedor_id, observacoes, criado_por)
    values (v_tipo, v_categoria, v_descricao, v_valor, v_vencimento, v_pago_em, v_fornecedor, v_observacoes, v_perfil)
    returning id into v_id;
    perform privado.auditar(v_perfil, 'lancamento.criado', 'lancamentos', v_id, null,
      (select to_jsonb(l) from public.lancamentos l where id = v_id));
  else
    select * into v_antes from public.lancamentos where id = p_id for update;
    if v_antes.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
    if v_antes.excluido_em is not null then raise exception 'LANCAMENTO_EXCLUIDO' using errcode = 'P0001'; end if;
    update public.lancamentos set tipo = v_tipo, categoria = v_categoria, descricao = v_descricao, valor = v_valor,
      vencimento = v_vencimento, pago_em = v_pago_em, fornecedor_id = v_fornecedor, observacoes = v_observacoes
    where id = p_id returning id into v_id;
    perform privado.auditar(v_perfil, 'lancamento.salvo', 'lancamentos', v_id, to_jsonb(v_antes),
      (select to_jsonb(l) from public.lancamentos l where id = v_id));  -- RN-28
  end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_id));
end $$;

-- ============ RESUMO (10.5, RN-19 a RN-23) ============
-- Vendido: vendas do período − devoluções do período (RN-23).
-- Custo das peças: custo das vendidas no período − custo das devolvidas no período.
-- RN-20: peça sem custo ("não sei") fica fora do lucro, inclusive a receita dela; o selo avisa.
-- RN-21: mercadoria comprada entra no caixa, mas não no lucro (a peça já entra pelo custo).
-- Taxas: dos recebimentos não anulados do período, fora o crédito da cliente.
create or replace function public.resumo_financeiro(p_de date, p_ate date)
returns table (vendido bigint, recebido bigint, falta_receber bigint, atrasado bigint,
               despesas_pagas bigint, outras_receitas bigint, sobrou_no_caixa bigint,
               custo_pecas bigint, perdas bigint, lucro_estimado bigint,
               itens_sem_custo int, estimativa_incompleta boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_vendido bigint; v_qtd bigint; v_recebido bigint; v_falta bigint; v_atrasado bigint;
  v_despesas bigint; v_despesas_lucro bigint; v_receitas bigint; v_custo bigint; v_perdas bigint;
  v_sem_custo int; v_receita_sem_custo bigint; v_taxas bigint;
begin
  perform privado.exigir_perfil();
  if p_de is null or p_ate is null or p_de > p_ate then raise exception 'PERIODO_INVALIDO' using errcode = 'P0001'; end if;

  select * into v_vendido, v_qtd from privado.vendido(p_de, p_ate);
  v_recebido := privado.recebido(p_de, p_ate);

  select coalesce(sum(saldo), 0) into v_falta from public.vendas_resumo where status = 'concluida' and saldo > 0;

  select coalesce(sum(s.pendente), 0) into v_atrasado from public.parcelas_situacao s
    join public.vendas v on v.id = s.venda_id
   where v.status = 'concluida' and s.pendente > 0 and s.vencimento < privado.hoje();

  select coalesce(sum(valor), 0), coalesce(sum(valor) filter (where categoria <> 'mercadoria'), 0)
    into v_despesas, v_despesas_lucro from public.lancamentos
   where tipo = 'despesa' and excluido_em is null and pago_em between p_de and p_ate;

  select coalesce(sum(valor), 0) into v_receitas from public.lancamentos
   where tipo = 'receita' and excluido_em is null and pago_em between p_de and p_ate;

  select coalesce(sum(r.taxa), 0) into v_taxas from public.recebimentos r
    join public.formas_pagamento f on f.id = r.forma_pagamento_id
   where r.anulado_em is null and r.natureza = 'recebimento' and f.tipo <> 'credito_cliente'
     and r.data between p_de and p_ate;

  -- Custo e receita sem custo: vendidas no período menos devolvidas no período.
  select coalesce(sum(i.quantidade * i.custo_unitario) filter (where i.custo_unitario is not null), 0),
         coalesce(sum(i.total) filter (where i.custo_unitario is null), 0),
         count(*) filter (where i.custo_unitario is null)
    into v_custo, v_receita_sem_custo, v_sem_custo
    from public.venda_itens i join public.vendas v on v.id = i.venda_id
   where v.tipo = 'venda' and v.status = 'concluida' and v.data_venda between p_de and p_ate;

  select v_custo - coalesce(sum(di.quantidade * i.custo_unitario) filter (where i.custo_unitario is not null), 0),
         v_receita_sem_custo - coalesce(sum(di.valor) filter (where i.custo_unitario is null), 0)
    into v_custo, v_receita_sem_custo
    from public.devolucoes d join public.devolucao_itens di on di.devolucao_id = d.id
    join public.venda_itens i on i.id = di.venda_item_id join public.vendas v on v.id = d.venda_id
   where v.status = 'concluida' and d.data between p_de and p_ate;

  -- Perdas pelo custo (10.5).
  select coalesce(sum(-m.quantidade * coalesce(m.custo_unitario, p.preco_custo, 0)), 0) into v_perdas
    from public.movimentos_estoque m join public.produtos p on p.id = m.produto_id
   where m.tipo = 'perda' and m.data between p_de and p_ate;

  return query select v_vendido, v_recebido, v_falta, v_atrasado, v_despesas, v_receitas,
    (v_recebido - v_taxas + v_receitas - v_despesas)::bigint,
    v_custo, v_perdas,
    (v_vendido - v_receita_sem_custo - v_custo - v_perdas - v_taxas + v_receitas - v_despesas_lucro)::bigint,
    v_sem_custo, v_sem_custo > 0;
end $$;

-- ============ RELATÓRIOS (RF-51) ============
-- Itens vendidos no período, já descontadas as devoluções do período (RN-23).
create function privado.itens_liquidos(p_de date, p_ate date)
returns table (venda_item_id uuid, produto_id uuid, descricao text, categoria_id uuid, cliente_id uuid,
               quantidade bigint, valor bigint)
language sql stable security definer set search_path = '' as $$
  select x.id, x.produto_id, x.descricao, x.categoria_id, x.cliente_id, sum(x.q)::bigint, sum(x.v)::bigint from (
    select i.id, i.produto_id, i.descricao, i.categoria_id, v.cliente_id, i.quantidade::bigint q, i.total::bigint v
      from public.venda_itens i join public.vendas v on v.id = i.venda_id
     where v.tipo = 'venda' and v.status = 'concluida' and v.data_venda between p_de and p_ate
    union all
    select i.id, i.produto_id, i.descricao, i.categoria_id, v.cliente_id, -di.quantidade::bigint, -di.valor::bigint
      from public.devolucoes d join public.devolucao_itens di on di.devolucao_id = d.id
      join public.venda_itens i on i.id = di.venda_item_id join public.vendas v on v.id = d.venda_id
     where v.status = 'concluida' and d.data between p_de and p_ate
  ) x group by x.id, x.produto_id, x.descricao, x.categoria_id, x.cliente_id
$$;

-- "Quanto vendi?": por dia, semana ou mês.
create or replace function public.relatorio_vendas_periodo(p_de date, p_ate date, p_agrupamento text default 'dia')
returns table (periodo text, vendido bigint, recebido bigint, quantidade int)
language plpgsql stable security definer set search_path = '' as $$
declare v_unidade text := case p_agrupamento when 'semana' then 'week' when 'mes' then 'month' else 'day' end;
begin
  perform privado.exigir_perfil();
  if p_de is null or p_ate is null or p_de > p_ate then raise exception 'PERIODO_INVALIDO' using errcode = 'P0001'; end if;
  return query
  with lin as (
    select date_trunc(v_unidade, v.data_venda)::date d, v.total::bigint vend, 0::bigint rec, 1 q
      from public.vendas v where v.tipo = 'venda' and v.status = 'concluida' and v.data_venda between p_de and p_ate
    union all
    select date_trunc(v_unidade, d.data)::date, -di.valor::bigint, 0, 0
      from public.devolucoes d join public.devolucao_itens di on di.devolucao_id = d.id
      join public.vendas v on v.id = d.venda_id where v.status = 'concluida' and d.data between p_de and p_ate
    union all
    select date_trunc(v_unidade, r.data)::date, 0, (case r.natureza when 'recebimento' then r.valor else -r.valor end)::bigint, 0
      from public.recebimentos r join public.formas_pagamento f on f.id = r.forma_pagamento_id
     where r.anulado_em is null and f.tipo <> 'credito_cliente' and r.data between p_de and p_ate
  )
  select to_char(lin.d, case p_agrupamento when 'mes' then 'MM/YYYY' else 'DD/MM/YYYY' end),
         sum(lin.vend)::bigint, sum(lin.rec)::bigint, sum(lin.q)::int
    from lin group by lin.d order by lin.d;
end $$;

-- "O que mais vende?"
create or replace function public.relatorio_produtos_mais_vendidos(p_de date, p_ate date)
returns table (produto_id uuid, descricao text, quantidade int, valor bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select x.produto_id, coalesce(max(p.nome), max(x.descricao)), sum(x.quantidade)::int, sum(x.valor)::bigint
    from privado.itens_liquidos(p_de, p_ate) x left join public.produtos p on p.id = x.produto_id
   where x.produto_id is not null
   group by x.produto_id having sum(x.quantidade) > 0
   order by 3 desc, 2;
end $$;

-- "Como vai cada categoria?"
create or replace function public.relatorio_por_categoria(p_de date, p_ate date)
returns table (categoria text, quantidade int, valor bigint, participacao numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select coalesce(c.nome, 'Sem categoria'), sum(x.quantidade)::int, sum(x.valor)::bigint,
         round(100.0 * sum(x.valor) / nullif(sum(sum(x.valor)) over (), 0), 2)
    from privado.itens_liquidos(p_de, p_ate) x left join public.categorias c on c.id = x.categoria_id
   group by c.nome having sum(x.quantidade) > 0
   order by 3 desc;
end $$;

-- "Quem mais compra?"
create or replace function public.relatorio_clientes(p_de date, p_ate date)
returns table (cliente_id uuid, nome text, total_comprado bigint, quantidade_compras int, ultima_compra date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select c.id, c.nome, coalesce(sum(x.valor), 0)::bigint,
         (select count(*) from public.vendas v where v.cliente_id = c.id and v.tipo = 'venda' and v.status = 'concluida'
             and v.data_venda between p_de and p_ate)::int,
         (select max(v.data_venda) from public.vendas v where v.cliente_id = c.id and v.tipo = 'venda' and v.status = 'concluida'
             and v.data_venda between p_de and p_ate)
    from privado.itens_liquidos(p_de, p_ate) x join public.clientes c on c.id = x.cliente_id
   group by c.id, c.nome having sum(x.valor) > 0
   order by 3 desc, 2;
end $$;

-- "Quem me deve?": pelo que falta pagar, não pelo valor original da parcela.
create or replace function public.relatorio_quem_me_deve()
returns table (cliente_id uuid, nome text, total bigint, atrasado bigint, parcela_mais_antiga date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select s.cliente_id, c.nome, sum(s.pendente)::bigint,
         coalesce(sum(s.pendente) filter (where s.vencimento < privado.hoje()), 0)::bigint,
         min(s.vencimento)
    from public.parcelas_situacao s join public.clientes c on c.id = s.cliente_id
    join public.vendas v on v.id = s.venda_id
   where v.status = 'concluida' and s.pendente > 0
   group by s.cliente_id, c.nome order by 3 desc, 2;
end $$;

create or replace function public.relatorio_acabando()
returns table (produto_id uuid, nome text, categoria text, quantidade int, estoque_minimo int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select p.id, p.nome, cat.nome, p.quantidade::int, p.estoque_minimo::int
    from public.produtos p left join public.categorias cat on cat.id = p.categoria_id
   where p.ativo and p.estoque_minimo is not null and p.quantidade <= p.estoque_minimo
   order by p.quantidade, p.nome;
end $$;

-- "O que entrou e o que saiu?": dinheiro que de fato entrou ou saiu no período.
-- Recebimentos (fora crédito da cliente), reembolsos, taxas e lançamentos pagos.
create or replace function public.relatorio_caixa(p_de date, p_ate date)
returns table (descricao text, tipo text, categoria text, valor bigint, vencimento date, pago_em date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  if p_de is null or p_ate is null or p_de > p_ate then raise exception 'PERIODO_INVALIDO' using errcode = 'P0001'; end if;
  return query
  select * from (
    select ('Venda nº ' || v.numero || ' · ' || f.nome)::text, 'receita'::text, 'venda'::text, r.valor::bigint, r.data, r.data
      from public.recebimentos r join public.vendas v on v.id = r.venda_id
      join public.formas_pagamento f on f.id = r.forma_pagamento_id
     where r.anulado_em is null and r.natureza = 'recebimento' and f.tipo <> 'credito_cliente' and r.data between p_de and p_ate
    union all
    select ('Dinheiro devolvido · venda nº ' || v.numero)::text, 'despesa', 'reembolso', r.valor::bigint, r.data, r.data
      from public.recebimentos r join public.vendas v on v.id = r.venda_id
      join public.formas_pagamento f on f.id = r.forma_pagamento_id
     where r.anulado_em is null and r.natureza = 'reembolso' and f.tipo <> 'credito_cliente' and r.data between p_de and p_ate
    union all
    select ('Taxa da maquininha · venda nº ' || v.numero)::text, 'despesa', 'taxa', r.taxa::bigint, r.data, r.data
      from public.recebimentos r join public.vendas v on v.id = r.venda_id
      join public.formas_pagamento f on f.id = r.forma_pagamento_id
     where r.anulado_em is null and r.natureza = 'recebimento' and f.tipo <> 'credito_cliente' and r.taxa > 0
       and r.data between p_de and p_ate
    union all
    select l.descricao, l.tipo, l.categoria, l.valor::bigint, l.vencimento, l.pago_em
      from public.lancamentos l
     where l.excluido_em is null and l.pago_em between p_de and p_ate
  ) t order by 6, 1;
end $$;

-- "O que está parado?": só vendas concluídas contam como venda.
create or replace function public.relatorio_parado(p_dias int default 180)
returns table (produto_id uuid, nome text, categoria text, ultima_venda date, dias_sem_venda int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select p.id, p.nome, cat.nome, u.ultima, (privado.hoje() - u.ultima)::int
    from public.produtos p left join public.categorias cat on cat.id = p.categoria_id
    left join lateral (select max(v.data_venda) ultima from public.venda_itens i join public.vendas v on v.id = i.venda_id
                        where i.produto_id = p.id and v.status = 'concluida' and v.tipo = 'venda') u on true
   where p.ativo and p.quantidade > 0
     and (u.ultima is null and p.criado_em::date < privado.hoje() - coalesce(p_dias, 180)
          or privado.hoje() - u.ultima > coalesce(p_dias, 180))
   order by 5 desc nulls first, 2;
end $$;

-- ============ DEVOLUÇÃO E TROCA (RF-38, RF-39, seção 7.6) ============
-- p_itens: [{"venda_item_id", "quantidade", "volta_ao_estoque": true|false}]
-- p_destino: 'dinheiro' (p_forma obrigatória), 'credito' ou 'troca' (vira crédito para a venda nova).
-- O valor devolvido primeiro abate o que a cliente ainda deve; só o que passar vira dinheiro ou crédito.
create function public.registrar_devolucao(p_chave uuid, p_venda uuid, p_itens jsonb, p_destino text,
                                           p_forma uuid default null, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_cliente uuid;
  v public.vendas_resumo; v_dev uuid; v_di uuid; it jsonb; i public.venda_itens;
  v_q int; v_ja int; v_ja_valor bigint; v_valor bigint; v_total_dev bigint := 0; v_estoque boolean;
  v_saldo_antes bigint; v_excesso bigint; v_forma public.formas_pagamento; v_rec uuid; v_custo bigint;
  v_abatido bigint; v_produtos uuid[];
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'registrar_devolucao',
    jsonb_build_object('venda', p_venda, 'itens', p_itens, 'destino', p_destino, 'forma', p_forma, 'motivo', p_motivo));
  if v_salvo is not null then return v_salvo; end if;

  if p_destino is null or p_destino not in ('dinheiro', 'credito', 'troca') then
    raise exception 'DESTINO_OBRIGATORIO' using errcode = 'P0001';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) < 1 then
    raise exception 'ITENS_INVALIDOS' using errcode = 'P0001';
  end if;
  if p_motivo is not null and length(p_motivo) > 300 then raise exception 'MOTIVO_INVALIDO' using errcode = 'P0001'; end if;

  -- Ordem de trava: cliente, venda, produtos.
  v_cliente := privado.travar_venda(p_venda);
  select * into v from public.vendas_resumo where id = p_venda;
  if v.status <> 'concluida' then raise exception 'VENDA_CANCELADA' using errcode = 'P0001'; end if;
  if v.tipo <> 'venda' then raise exception 'VENDA_SEM_ITENS' using errcode = 'P0001'; end if;
  if p_destino in ('credito', 'troca') and v_cliente is null then raise exception 'CREDITO_SEM_CLIENTE' using errcode = 'P0001'; end if;
  select array_agg(distinct i2.produto_id order by i2.produto_id) into v_produtos
    from public.venda_itens i2 where i2.venda_id = p_venda and i2.produto_id is not null;
  perform 1 from public.produtos where id = any(coalesce(v_produtos, '{}')) order by id for update;

  v_saldo_antes := v.saldo;
  insert into public.devolucoes (venda_id, data, motivo, criado_por)
  values (p_venda, privado.hoje(), nullif(trim(p_motivo), ''), v_perfil) returning id into v_dev;

  for it in select * from jsonb_array_elements(p_itens) loop
    begin
      v_q := (it ->> 'quantidade')::int;
      v_estoque := coalesce((it ->> 'volta_ao_estoque')::boolean, true);
      select * into i from public.venda_itens where id = (it ->> 'venda_item_id')::uuid and venda_id = p_venda;
    exception when others then raise exception 'ITENS_INVALIDOS' using errcode = 'P0001';
    end;
    if i.id is null then raise exception 'ITENS_INVALIDOS' using errcode = 'P0001'; end if;
    select coalesce(sum(di.quantidade), 0), coalesce(sum(di.valor), 0) into v_ja, v_ja_valor
      from public.devolucao_itens di where di.venda_item_id = i.id;
    if v_q is null or v_q < 1 or v_q > i.quantidade - v_ja then raise exception 'DEVOLUCAO_ACIMA_DO_VENDIDO' using errcode = 'P0001'; end if;
    -- Valor proporcional ao que ela pagou pela peça (já com desconto); a última leva o resto.
    v_valor := case when v_ja + v_q = i.quantidade then i.total - v_ja_valor
                    else least(privado.arredondar_divisao(i.total::numeric * v_q, i.quantidade), i.total - v_ja_valor) end;
    insert into public.devolucao_itens (devolucao_id, venda_item_id, quantidade, valor, destino)
    values (v_dev, i.id, v_q, v_valor, case when v_estoque then 'estoque' else 'perda' end) returning id into v_di;
    v_total_dev := v_total_dev + v_valor;
    if i.produto_id is not null then
      v_custo := i.custo_unitario;
      insert into public.movimentos_estoque (produto_id, tipo, quantidade, custo_unitario, devolucao_item_id, motivo, criado_por)
      values (i.produto_id, 'devolucao', v_q, v_custo, v_di, 'Devolução da venda nº ' || v.numero, v_perfil);
      if not v_estoque then
        insert into public.movimentos_estoque (produto_id, tipo, quantidade, custo_unitario, devolucao_item_id, motivo, criado_por)
        values (i.produto_id, 'perda', -v_q, v_custo, v_di, 'Voltou sem condição de venda (venda nº ' || v.numero || ')', v_perfil);
      end if;
    end if;
  end loop;

  -- O que ela já pagou além do novo valor da venda volta para ela.
  select * into v from public.vendas_resumo where id = p_venda;
  v_excesso := greatest(v.pago - v.efetivo, 0);
  v_abatido := v_total_dev - v_excesso;
  if v_excesso > 0 then
    if p_destino = 'dinheiro' then
      select * into v_forma from public.formas_pagamento where id = p_forma and tipo <> 'credito_cliente';
      if v_forma.id is null then raise exception 'FORMA_INVALIDA' using errcode = 'P0001'; end if;
    else
      select * into v_forma from public.formas_pagamento where tipo = 'credito_cliente';
    end if;
    insert into public.recebimentos (venda_id, natureza, valor, data, forma_pagamento_id, criado_por)
    values (p_venda, 'reembolso', v_excesso, privado.hoje(), v_forma.id, v_perfil) returning id into v_rec;
    if p_destino <> 'dinheiro' then
      insert into public.creditos_cliente (cliente_id, valor, recebimento_id) values (v_cliente, v_excesso, v_rec);
    end if;
  end if;
  -- Parcelas continuam somando o total; a view parcelas_situacao já abate a devolução das últimas.

  perform privado.auditar(v_perfil, 'venda.devolucao', 'devolucoes', v_dev, null,
    jsonb_build_object('venda_id', p_venda, 'valor', v_total_dev, 'abatido', v_abatido, 'excesso', v_excesso,
                       'destino', p_destino, 'itens', p_itens));
  return privado.concluir_operacao(p_chave, jsonb_build_object(
    'id', v_dev, 'venda_id', p_venda, 'cliente_id', v_cliente, 'valor', v_total_dev, 'abatido', v_abatido,
    'devolvido', case when p_destino = 'dinheiro' then v_excesso else 0 end,
    'credito', case when p_destino <> 'dinheiro' then v_excesso else 0 end,
    'credito_disponivel', case when v_cliente is null then 0 else privado.credito_disponivel(v_cliente) end,
    'saldo_antes', v_saldo_antes, 'saldo_depois', v.saldo));
end $$;

-- Liga a devolução à venda nova da troca (RF-39). Só a mesma cliente, venda nova e ainda sem vínculo.
create function public.vincular_troca(p_chave uuid, p_devolucao uuid, p_venda_nova uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; d public.devolucoes; v_cli_antiga uuid; v_cli_nova uuid;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'vincular_troca', jsonb_build_object('d', p_devolucao, 'v', p_venda_nova));
  if v_salvo is not null then return v_salvo; end if;
  select * into d from public.devolucoes where id = p_devolucao for update;
  if d.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if d.venda_troca_id is not null then raise exception 'TROCA_JA_VINCULADA' using errcode = 'P0001'; end if;
  select cliente_id into v_cli_antiga from public.vendas where id = d.venda_id;
  select cliente_id into v_cli_nova from public.vendas where id = p_venda_nova and status = 'concluida' and tipo = 'venda';
  if v_cli_nova is null or v_cli_nova is distinct from v_cli_antiga or p_venda_nova = d.venda_id then
    raise exception 'TROCA_INVALIDA' using errcode = 'P0001';
  end if;
  update public.devolucoes set venda_troca_id = p_venda_nova where id = p_devolucao;
  perform privado.auditar(v_perfil, 'venda.troca', 'devolucoes', p_devolucao, to_jsonb(d),
    (select to_jsonb(x) from public.devolucoes x where id = p_devolucao));
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_devolucao, 'venda_troca_id', p_venda_nova));
end $$;

-- ============ ANIVERSARIANTES DA SEMANA (RF-20) ============
-- Hoje e os próximos 6 dias, quem aceita mensagens; 29/02 cai em 28/02 nos anos comuns.
create function public.aniversariantes_semana()
returns table (cliente_id uuid, nome text, whatsapp text, dia int, mes int, faltam int)
language plpgsql stable security definer set search_path = '' as $$
declare v_hoje date := privado.hoje();
begin
  perform privado.exigir_perfil();
  return query
  select c.id, c.nome, coalesce(c.whatsapp, c.telefone), c.aniversario_dia::int, c.aniversario_mes::int, x.n::int
    from public.clientes c
    cross join lateral (
      select min(g.n) n from generate_series(0, 6) g(n)
       where extract(month from v_hoje + g.n) = c.aniversario_mes
         and (extract(day from v_hoje + g.n) = c.aniversario_dia
              or (c.aniversario_mes = 2 and c.aniversario_dia = 29 and extract(day from v_hoje + g.n) = 28
                  and extract(day from (date_trunc('year', v_hoje + g.n) + interval '1 month 28 days')::date) <> 29))
    ) x
   where c.ativo and c.anonimizado_em is null and c.aceita_mensagens and x.n is not null
   order by x.n, c.nome;
end $$;

revoke all on function privado.itens_liquidos(date, date) from public, anon, authenticated;
revoke all on function
  public.registrar_devolucao(uuid, uuid, jsonb, text, uuid, text), public.vincular_troca(uuid, uuid, uuid),
  public.aniversariantes_semana()
  from public, anon;
grant execute on function
  public.registrar_devolucao(uuid, uuid, jsonb, text, uuid, text), public.vincular_troca(uuid, uuid, uuid),
  public.aniversariantes_semana()
  to authenticated;
