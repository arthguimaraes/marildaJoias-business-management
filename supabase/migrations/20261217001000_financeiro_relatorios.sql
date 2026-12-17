-- Fase 5: Financeiro e relatórios (seção 7.8, 7.9; RF-47 a RF-52, RF-50).
-- Devoluções e trocas também entram nesta fase (RF-38, RF-39).

-- ============ LANCAMENTOS: DESPESAS E OUTRAS RECEITAS (RF-48) ============

create function public.salvar_lancamento(p_chave uuid, p_dados jsonb, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antes public.lancamentos; v_id uuid;
  v_tipo text := p_dados ->> 'tipo';
  v_categoria text := p_dados ->> 'categoria';
  v_descricao text := privado.texto(p_dados, 'descricao');
  v_valor bigint := (p_dados ->> 'valor')::bigint;
  v_vencimento date := nullif(p_dados ->> 'vencimento', '')::date;
  v_pago_em date := nullif(p_dados ->> 'pago_em', '')::date;
  v_fornecedor uuid := nullif(p_dados ->> 'fornecedor_id', '')::uuid;
  v_observacoes text := privado.texto(p_dados, 'observacoes');
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_lancamento', jsonb_build_object('d', p_dados, 'id', p_id));
  if v_salvo is not null then return v_salvo; end if;

  if v_tipo not in ('despesa', 'receita') then raise exception 'TIPO_INVALIDO' using errcode = 'P0001'; end if;
  if v_categoria not in ('mercadoria', 'embalagem', 'transporte', 'aluguel', 'contas',
                         'divulgacao', 'conserto', 'impostos', 'outros') then raise exception 'CATEGORIA_INVALIDA' using errcode = 'P0001'; end if;
  if v_descricao is null then raise exception 'DESCRICAO_INVALIDA' using errcode = 'P0001'; end if;
  if v_valor is null or v_valor <= 0 then raise exception 'VALOR_INVALIDO' using errcode = 'P0001'; end if;
  if v_vencimento is null or v_vencimento > privado.hoje() then raise exception 'VENCIMENTO_INVALIDO' using errcode = 'P0001'; end if;
  if v_pago_em is not null and v_pago_em > privado.hoje() then raise exception 'PAGAMENTO_FUTURO' using errcode = 'P0001'; end if;
  if v_fornecedor is not null and not exists (select 1 from public.fornecedores where id = v_fornecedor) then
    raise exception 'FORNECEDOR_INVALIDO' using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into public.lancamentos (tipo, categoria, descricao, valor, vencimento, pago_em, fornecedor_id, observacoes, criado_por)
    values (v_tipo, v_categoria, v_descricao, v_valor, v_vencimento, v_pago_em, v_fornecedor, v_observacoes, v_perfil)
    returning id into v_id;
  else
    select * into v_antes from public.lancamentos where id = p_id for update;
    if v_antes.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
    if v_antes.excluido_em is not null then raise exception 'LANCAMENTO_EXCLUIDO' using errcode = 'P0001'; end if;
    update public.lancamentos set tipo = v_tipo, categoria = v_categoria, descricao = v_descricao, valor = v_valor,
      vencimento = v_vencimento, pago_em = v_pago_em, fornecedor_id = v_fornecedor,
      observacoes = v_observacoes, atualizado_em = now()
    where id = p_id returning id into v_id;
    perform privado.auditar(v_perfil, 'lancamento.salvo', 'lancamentos', v_id, to_jsonb(v_antes),
      (select to_jsonb(l) from public.lancamentos l where id = v_id));  -- RN-28
  end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_id));
end $$;

create function public.excluir_lancamento(p_chave uuid, p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antes public.lancamentos;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'excluir_lancamento', jsonb_build_object('id', p_id));
  if v_salvo is not null then return v_salvo; end if;
  select * into v_antes from public.lancamentos where id = p_id for update;
  if v_antes.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if v_antes.excluido_em is not null then raise exception 'LANCAMENTO_EXCLUIDO' using errcode = 'P0001'; end if;
  update public.lancamentos set excluido_em = now() where id = p_id;
  perform privado.auditar(v_perfil, 'lancamento.excluido', 'lancamentos', p_id, to_jsonb(v_antes), null);  -- RN-28
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_id, 'excluido', true));
end $$;

-- ============ COMPLETAR CUSTO (RF-50, RN-22) ============

create function public.completar_custo(p_chave uuid, p_venda_item uuid, p_custo bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antes public.venda_itens;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'completar_custo', jsonb_build_object('i', p_venda_item, 'c', p_custo));
  if v_salvo is not null then return v_salvo; end if;
  if p_custo is null or p_custo < 0 then raise exception 'CUSTO_INVALIDO' using errcode = 'P0001'; end if;
  select * into v_antes from public.venda_itens where id = p_venda_item;
  if v_antes.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if v_antes.custo_unitario is not null then raise exception 'CUSTO_JA_PREENCHIDO' using errcode = 'P0001'; end if;  -- RN-22
  update public.venda_itens set custo_unitario = p_custo where id = p_venda_item;
  perform privado.auditar(v_perfil, 'item.custo_completado', 'venda_itens', p_venda_item,
    jsonb_build_object('custo_unitario', null), jsonb_build_object('custo_unitario', p_custo));
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_venda_item));
end $$;

-- ============ RESUMO FINANCEIRO (RF-47, RF-49) ============

create function public.resumo_financeiro(p_de date, p_ate date)
returns table (vendido bigint, recebido bigint, falta_receber bigint, atrasado bigint,
               despesas_pagas bigint, outras_receitas bigint, sobrou_no_caixa bigint,
               custo_pecas bigint, perdas bigint, lucro_estimado bigint,
               itens_sem_custo int, estimativa_incompleta boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_vendido bigint; v_vendido_qtd bigint; v_recebido bigint; v_falta bigint; v_atrasado bigint;
  v_despesas bigint; v_receitas bigint; v_custo bigint; v_perdas bigint; v_sem_custo int;
  v_taxas bigint := 0;
begin
  perform privado.exigir_perfil();

  -- Vendido (10.5): total das vendas concluída do período − devoluções do período.
  select * into v_vendido, v_vendido_qtd from privado.vendido(p_de, p_ate);

  -- Recebido (10.5): recebimentos − reembolsos, não anulados, exceto crédito da cliente.
  select privado.recebido(p_de, p_ate) into v_recebido;

  -- Falta receber: saldo de todas as vendas concluída, não depende do período (RN-17: saldo anterior conta).
  select coalesce(sum(saldo), 0) into v_falta from public.vendas_resumo
   where status = 'concluida' and saldo > 0;

  -- Atrasado: soma do pendente de parcelas com vencimento anterior a hoje.
  select coalesce(sum(pendente), 0) into v_atrasado from public.parcelas_situacao s
   join public.vendas v on v.id = s.venda_id
   where v.status = 'concluida' and s.pendente > 0 and s.vencimento < privado.hoje();

  -- Despesas pagas do período.
  select coalesce(sum(valor), 0) into v_despesas from public.lancamentos
   where tipo = 'despesa' and excluido_em is null and pago_em is not null and pago_em between p_de and p_ate;

  -- Outras receitas do período (não crédito da cliente).
  select coalesce(sum(valor), 0) into v_receitas from public.lancamentos
   where tipo = 'receita' and excluido_em is null and pago_em is not null and pago_em between p_de and p_ate;

  -- Custo das peças vendidas no período (fotografado).
  select coalesce(sum(i.quantidade * i.custo_unitario), 0) into v_custo from public.venda_itens i
   join public.vendas v on v.id = i.venda_id
   where v.status = 'concluida' and v.data_venda between p_de and p_ate
     and i.custo_unitario is not null;

  -- Perdas do período (movimentos tipo perda).
  select coalesce(sum(-quantidade), 0) into v_perdas from public.movimentos_estoque
   where tipo = 'perda' and data between p_de and p_ate;

  -- Peças vendidas sem custo (para o aviso de estimativa incompleta).
  select count(distinct i.id) into v_sem_custo from public.venda_itens i
   join public.vendas v on v.id = i.venda_id
   where v.status = 'concluida' and v.data_venda between p_de and p_ate
     and i.custo_unitario is null and i.produto_id is not null;

  -- Sobrou no caixa = Recebido − taxas + outras receitas − despesas pagas.
  -- Taxa: somar taxas dos recebimentos do período.
  select coalesce(sum(taxa), 0) into v_taxas from public.recebimentos r
   join public.formas_pagamento f on f.id = r.forma_pagamento_id
   where r.anulado_em is null and r.data between p_de and p_ate;

  return query
  select v_vendido, v_recebido, v_falta, v_atrasado, v_despesas, v_receitas,
    (v_recebido - v_taxas + v_receitas - v_despesas)::bigint,
    v_custo, v_perdas,
    (v_vendido - v_custo - v_perdas - v_taxas + v_receitas - v_despesas)::bigint,
    v_sem_custo, v_sem_custo > 0;
end $$;

-- ============ RELATÓRIOS (RF-51) ============

-- Vendido por dia/semana/mês (relatório "Quanto vendi?").
create function public.relatorio_vendas_periodo(p_de date, p_ate date, p_agrupamento text default 'dia')
returns table (periodo text, vendido bigint, recebido bigint, quantidade int)
language plpgsql stable security definer set search_path = '' as $$
declare v_campo text;
begin
  perform privado.exigir_perfil();
  v_campo := case p_agrupamento when 'semana' then 'date_trunc(''week'', data_venda)::date'
                                when 'mes' then 'date_trunc(''month'', data_venda)::date'
                                else 'data_venda' end;
  return query
  execute format($q$
    select to_char(%1$s, 'DD/MM/YYYY') as periodo,
           (coalesce(sum(v.total), 0) - coalesce((select sum(di.valor) from public.devolucoes d
             join public.devolucao_itens di on di.devolucao_id = d.id
             join public.vendas vv on vv.id = d.venda_id
             where vv.status = 'concluida' and d.data between p_de and p_ate and vv.data_venda = %1$s), 0))::bigint as vendido,
           coalesce((select sum(case r.natureza when 'recebimento' then r.valor else -r.valor end)
             from public.recebimentos r join public.formas_pagamento fp on fp.id = r.forma_pagamento_id
             where r.anulado_em is null and fp.tipo <> 'credito_cliente' and r.data between p_de and p_ate
             and r.venda_id in (select id from public.vendas where data_venda = %1$s)), 0)::bigint as recebido,
           count(*) as quantidade
      from public.vendas v
     where v.tipo = 'venda' and v.status = 'concluida' and v.data_venda between p_de and p_ate
     group by %1$s order by %1$s
  $q$, v_campo);
end $$;

-- Produtos mais vendidos (relatório "O que mais vende?").
create function public.relatorio_produtos_mais_vendidos(p_de date, p_ate date)
returns table (produto_id uuid, descricao text, quantidade int, valor bigint)
language sql stable security definer set search_path = '' as $$
  select i.produto_id, max(i.descricao) as descricao, sum(i.quantidade) as quantidade,
         sum(i.total) as valor
    from public.venda_itens i join public.vendas v on v.id = i.venda_id
   where v.status = 'concluida' and v.data_venda between p_de and p_ate and i.produto_id is not null
   group by i.produto_id order by quantidade desc, descricao;
$$;

-- Por categoria (relatório "Como vai cada categoria?").
create function public.relatorio_por_categoria(p_de date, p_ate date)
returns table (categoria text, quantidade int, valor bigint, participacao numeric)
language sql stable security definer set search_path = '' as $$
  select c.nome as categoria, sum(i.quantidade) as quantidade, sum(i.total) as valor,
         round(100.0 * sum(i.total) / nullif(sum(sum(i.total)) over (), 0), 2) as participacao
    from public.venda_itens i join public.vendas v on v.id = i.venda_id
    join public.categorias c on c.id = i.categoria_id
   where v.status = 'concluida' and v.data_venda between p_de and p_ate
   group by c.nome order by valor desc;
$$;

-- Clientes que mais compram (relatório "Quem mais compra?").
create function public.relatorio_clientes(p_de date, p_ate date)
returns table (cliente_id uuid, nome text, total_comprado bigint, quantidade_compras int, ultima_compra date)
language sql stable security definer set search_path = '' as $$
  select v.cliente_id, c.nome, sum(v.efetivo) as total_comprado, count(*) as quantidade_compras,
         max(v.data_venda) as ultima_compra
    from public.vendas_resumo v join public.clientes c on c.id = v.cliente_id
   where v.tipo = 'venda' and v.status = 'concluida' and v.data_venda between p_de and p_ate
   group by v.cliente_id, c.nome order by total_comprado desc;
$$;

-- Quem me deve (relatório "Quem me deve?").
create function public.relatorio_quem_me_deve()
returns table (cliente_id uuid, nome text, total bigint, atrasado bigint, parcela_mais_antiga date)
language sql stable security definer set search_path = '' as $$
  select s.cliente_id, c.nome, sum(s.valor) as total,
         coalesce(sum(s.pendente) filter (where s.vencimento < privado.hoje()), 0) as atrasado,
         min(s.vencimento) as parcela_mais_antiga
    from public.parcelas_situacao s join public.clientes c on c.id = s.cliente_id
   join public.vendas v on v.id = s.venda_id
   where v.status = 'concluida' and s.pendente > 0
   group by s.cliente_id, c.nome order by total desc;
$$;

-- O que está acabando (relatório "O que está acabando?").
create function public.relatorio_acabando()
returns table (produto_id uuid, nome text, categoria text, quantidade int, estoque_minimo int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome, cat.nome as categoria, p.quantidade, p.estoque_minimo
    from public.produtos p join public.categorias cat on cat.id = p.categoria_id
   where p.ativo and p.estoque_minimo is not null and p.quantidade > 0 and p.quantidade <= p.estoque_minimo
   order by p.quantidade, p.nome;
$$;

-- O que entrou e o que saiu (relatório "O que entrou e o que saiu?").
create function public.relatorio_caixa(p_de date, p_ate date)
returns table (descricao text, tipo text, categoria text, valor bigint, vencimento date, pago_em date)
language sql stable security definer set search_path = '' as $$
  select l.descricao, l.tipo, l.categoria, l.valor, l.vencimento, l.pago_em
    from public.lancamentos l
   where l.excluido_em is null and l.vencimento between p_de and p_ate
   order by l.vencimento, l.descricao;
$$;

-- O que está parado (RF-51, item [S]: produtos sem venda há mais de 180 dias).
create function public.relatorio_parado(p_dias int default 180)
returns table (produto_id uuid, nome text, categoria text, ultima_venda date, dias_sem_venda int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome, cat.nome as categoria,
         max(v.data_venda) as ultima_venda,
         (privado.hoje() - max(v.data_venda)) as dias_sem_venda
    from public.produtos p join public.categorias cat on cat.id = p.categoria_id
    left join public.venda_itens i on i.produto_id = p.id
    left join public.vendas v on v.id = i.venda_id and v.status = 'concluida'
   where p.ativo
   group by p.id, p.nome, cat.nome
   having max(v.data_venda) is null or privado.hoje() - max(v.data_venda) > p_dias
   order by dias_sem_venda desc nulls last;
$$;

-- ============ ACESSO ============
revoke all on function
  public.salvar_lancamento(uuid, jsonb, uuid), public.excluir_lancamento(uuid, uuid),
  public.completar_custo(uuid, uuid, bigint),
  public.resumo_financeiro(date, date),
  public.relatorio_vendas_periodo(date, date, text), public.relatorio_produtos_mais_vendidos(date, date),
  public.relatorio_por_categoria(date, date), public.relatorio_clientes(date, date),
  public.relatorio_quem_me_deve(), public.relatorio_acabando(),
  public.relatorio_caixa(date, date), public.relatorio_parado(int)
  from public, anon;
grant execute on function
  public.salvar_lancamento(uuid, jsonb, uuid), public.excluir_lancamento(uuid, uuid),
  public.completar_custo(uuid, uuid, bigint),
  public.resumo_financeiro(date, date),
  public.relatorio_vendas_periodo(date, date, text), public.relatorio_produtos_mais_vendidos(date, date),
  public.relatorio_por_categoria(date, date), public.relatorio_clientes(date, date),
  public.relatorio_quem_me_deve(), public.relatorio_acabando(),
  public.relatorio_caixa(date, date), public.relatorio_parado(int)
  to authenticated;
