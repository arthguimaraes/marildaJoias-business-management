-- Fase 4: importação e carga inicial (seção 16).
-- O navegador lê a planilha, normaliza e envia as linhas em blocos de até 200 (16.6).
-- O servidor revalida tudo ao concluir, em uma transação só: ou entra tudo, ou nada (CA-23).

alter table public.importacao_linhas
  add column repetido text check (repetido in ('certo', 'provavel', 'possivel')),
  add column repetido_linha int,        -- repetido dentro da própria planilha
  add column resultado jsonb;           -- o que a conclusão fez com a linha (usado ao desfazer)

-- ============ AUXILIARES ============
create function privado.importacao_aberta(p_importacao uuid) returns public.importacoes
language plpgsql security definer set search_path = '' as $$
declare v public.importacoes;
begin
  select * into v from public.importacoes where id = p_importacao for update;
  if v.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if v.status <> 'em_revisao' then raise exception 'IMPORTACAO_FECHADA' using errcode = 'P0001'; end if;
  return v;
end $$;

-- Categoria pelo nome; cria se não existir (a planilha pode trazer categorias novas).
create function privado.categoria_por_nome(p_nome text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if nullif(trim(p_nome), '') is null then raise exception 'CATEGORIA_INVALIDA' using errcode = 'P0001'; end if;
  select id into v from public.categorias where privado.normalizar(nome) = privado.normalizar(p_nome) order by ordem limit 1;
  if v is null then
    v := (public.salvar_categoria(gen_random_uuid(), jsonb_build_object('nome', trim(p_nome))) ->> 'id')::uuid;
  end if;
  return v;
end $$;

create function privado.fornecedor_por_nome(p_nome text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if nullif(trim(p_nome), '') is null then return null; end if;
  select id into v from public.fornecedores where privado.normalizar(nome) = privado.normalizar(p_nome) limit 1;
  if v is null then
    v := (public.salvar_fornecedor(gen_random_uuid(), jsonb_build_object('nome', trim(p_nome))) ->> 'id')::uuid;
  end if;
  return v;
end $$;

-- Converte os dados de uma linha de produto no formato de salvar_produto.
create function privado.dados_produto(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return jsonb_strip_nulls(jsonb_build_object(
    'nome', p ->> 'nome', 'categoria_id', privado.categoria_por_nome(p ->> 'categoria'),
    'preco_venda', p -> 'preco_venda', 'preco_custo', p -> 'preco_custo', 'estoque_minimo', p -> 'estoque_minimo',
    'fornecedor_id', privado.fornecedor_por_nome(p ->> 'fornecedor'), 'codigo', p ->> 'codigo',
    'tamanho', p ->> 'tamanho', 'material', p ->> 'material', 'descricao', p ->> 'descricao', 'observacoes', p ->> 'observacoes'));
end $$;

create function privado.campos_produto(p public.produtos) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('nome', p.nome, 'categoria_id', p.categoria_id, 'preco_venda', p.preco_venda,
    'preco_custo', p.preco_custo, 'estoque_minimo', p.estoque_minimo, 'fornecedor_id', p.fornecedor_id, 'codigo', p.codigo,
    'tamanho', p.tamanho, 'material', p.material, 'descricao', p.descricao, 'observacoes', p.observacoes)
$$;

create function privado.campos_cliente(c public.clientes) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('nome', c.nome, 'telefone', c.telefone, 'whatsapp', c.whatsapp, 'email', c.email,
    'aniversario_dia', c.aniversario_dia, 'aniversario_mes', c.aniversario_mes, 'aniversario_ano', c.aniversario_ano,
    'endereco', c.endereco, 'observacoes', c.observacoes, 'aceita_mensagens', c.aceita_mensagens)
$$;

-- ============ INICIAR, SALVAR LINHAS, DECIDIR ============
create function public.iniciar_importacao(p_chave uuid, p_tipo text, p_nome_arquivo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_id uuid;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'iniciar_importacao', jsonb_build_object('t', p_tipo, 'n', p_nome_arquivo));
  if v_salvo is not null then return v_salvo; end if;
  if p_tipo is null or p_tipo not in ('produtos', 'clientes') then raise exception 'TIPO_INVALIDO' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('importacao'));
  if exists (select 1 from public.importacoes where status = 'em_revisao') then
    raise exception 'IMPORTACAO_EM_ANDAMENTO' using errcode = 'P0001';
  end if;
  insert into public.importacoes (tipo, nome_arquivo, criado_por)
  values (p_tipo, coalesce(nullif(left(trim(p_nome_arquivo), 200), ''), 'planilha'), v_perfil) returning id into v_id;
  perform privado.auditar(v_perfil, 'importacao.iniciada', 'importacoes', v_id, null, jsonb_build_object('tipo', p_tipo));
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_id));
end $$;

-- p_linhas: [{numero, original, dados, problemas, decisao?}]. Sem decisao, mantém a que já estava.
create function public.salvar_linhas_importacao(p_chave uuid, p_importacao uuid, p_linhas jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_total int;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_linhas_importacao', jsonb_build_object('i', p_importacao, 'l', p_linhas));
  if v_salvo is not null then return v_salvo; end if;
  perform privado.importacao_aberta(p_importacao);
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then raise exception 'LINHAS_INVALIDAS' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_linhas) > 200 then raise exception 'BLOCO_GRANDE' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(p_linhas) x
              where coalesce((x ->> 'numero')::int, 0) < 1 or jsonb_typeof(x -> 'dados') <> 'object'
                 or coalesce(x ->> 'decisao', 'pendente') not in ('pendente', 'criar', 'atualizar', 'somar_estoque', 'ignorar')) then
    raise exception 'LINHAS_INVALIDAS' using errcode = 'P0001';
  end if;
  insert into public.importacao_linhas (importacao_id, numero, original, dados, problemas, decisao)
  select p_importacao, (x ->> 'numero')::int, coalesce(x -> 'original', '{}'), x -> 'dados', coalesce(x -> 'problemas', '[]'),
         coalesce(x ->> 'decisao', 'pendente')
    from jsonb_array_elements(p_linhas) x
  on conflict (importacao_id, numero) do update
    set original = excluded.original, dados = excluded.dados, problemas = excluded.problemas,
        decisao = case when (select x ? 'decisao' from jsonb_array_elements(p_linhas) x
                              where (x ->> 'numero')::int = excluded.numero limit 1)
                       then excluded.decisao else public.importacao_linhas.decisao end;
  select count(*) into v_total from public.importacao_linhas where importacao_id = p_importacao;
  if v_total > 2000 then raise exception 'LIMITE_LINHAS' using errcode = 'P0001'; end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('total', v_total));
end $$;

-- Procura repetidos no cadastro e dentro da planilha (16.5).
create function public.analisar_repetidos(p_chave uuid, p_importacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v public.importacoes; l record;
  v_existente uuid; v_grau text; v_linha int; v_tel text[];
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'analisar_repetidos', jsonb_build_object('i', p_importacao));
  if v_salvo is not null then return v_salvo; end if;
  v := privado.importacao_aberta(p_importacao);
  for l in select * from public.importacao_linhas where importacao_id = p_importacao order by numero loop
    v_existente := null; v_grau := null; v_linha := null;
    if v.tipo = 'produtos' then
      if nullif(trim(l.dados ->> 'codigo'), '') is not null then
        select id into v_existente from public.produtos where privado.normalizar(codigo) = privado.normalizar(l.dados ->> 'codigo');
        if v_existente is not null then v_grau := 'certo'; end if;
        select numero into v_linha from public.importacao_linhas
         where importacao_id = p_importacao and numero < l.numero
           and privado.normalizar(dados ->> 'codigo') = privado.normalizar(l.dados ->> 'codigo') order by numero limit 1;
        if v_linha is not null then v_grau := coalesce(v_grau, 'certo'); end if;
      end if;
      if v_grau is null then
        select p.id into v_existente from public.produtos p join public.categorias c on c.id = p.categoria_id
         where privado.normalizar(p.nome) = privado.normalizar(l.dados ->> 'nome')
           and privado.normalizar(c.nome) = privado.normalizar(l.dados ->> 'categoria')
           and coalesce(privado.normalizar(p.tamanho), '') = coalesce(privado.normalizar(l.dados ->> 'tamanho'), '') limit 1;
        if v_existente is not null then v_grau := 'provavel'; end if;
        select numero into v_linha from public.importacao_linhas
         where importacao_id = p_importacao and numero < l.numero
           and privado.normalizar(dados ->> 'nome') = privado.normalizar(l.dados ->> 'nome')
           and privado.normalizar(dados ->> 'categoria') = privado.normalizar(l.dados ->> 'categoria')
           and coalesce(privado.normalizar(dados ->> 'tamanho'), '') = coalesce(privado.normalizar(l.dados ->> 'tamanho'), '')
         order by numero limit 1;
        if v_linha is not null then v_grau := coalesce(v_grau, 'provavel'); end if;
      end if;
      if v_grau is null then
        select p.id into v_existente from public.produtos p join public.categorias c on c.id = p.categoria_id
         where privado.normalizar(c.nome) = privado.normalizar(l.dados ->> 'categoria')
           and p.preco_venda = (l.dados ->> 'preco_venda')::bigint
           and extensions.similarity(privado.normalizar(p.nome), privado.normalizar(l.dados ->> 'nome')) >= 0.7
         order by extensions.similarity(privado.normalizar(p.nome), privado.normalizar(l.dados ->> 'nome')) desc limit 1;
        if v_existente is not null then v_grau := 'possivel'; end if;
      end if;
    else
      v_tel := array_remove(array[nullif(l.dados ->> 'telefone', ''), nullif(l.dados ->> 'whatsapp', '')], null);
      if cardinality(v_tel) > 0 then
        select id, case when privado.normalizar(nome) = privado.normalizar(l.dados ->> 'nome') then 'certo' else 'provavel' end
          into v_existente, v_grau
          from public.clientes
         where anonimizado_em is null and (telefone = any(v_tel) or whatsapp = any(v_tel))
         order by (privado.normalizar(nome) = privado.normalizar(l.dados ->> 'nome')) desc limit 1;
        select numero into v_linha from public.importacao_linhas
         where importacao_id = p_importacao and numero < l.numero
           and (dados ->> 'telefone' = any(v_tel) or dados ->> 'whatsapp' = any(v_tel)) order by numero limit 1;
        if v_linha is not null and v_grau is null then v_grau := 'provavel'; end if;
      end if;
      if v_grau is null then
        select id into v_existente from public.clientes
         where anonimizado_em is null
           and extensions.similarity(privado.normalizar(nome), privado.normalizar(l.dados ->> 'nome')) >= 0.8
         order by extensions.similarity(privado.normalizar(nome), privado.normalizar(l.dados ->> 'nome')) desc limit 1;
        if v_existente is not null then v_grau := 'possivel'; end if;
      end if;
    end if;
    update public.importacao_linhas
       set repetido = v_grau, registro_existente_id = v_existente, repetido_linha = v_linha,
           decisao = case when decisao <> 'pendente' then decisao
                          when v_grau in ('certo', 'provavel') then 'pendente' else 'criar' end
     where importacao_id = p_importacao and numero = l.numero;
  end loop;
  return privado.concluir_operacao(p_chave, (select jsonb_build_object(
    'certos', count(*) filter (where repetido = 'certo'), 'provaveis', count(*) filter (where repetido = 'provavel'),
    'possiveis', count(*) filter (where repetido = 'possivel'))
    from public.importacao_linhas where importacao_id = p_importacao));
end $$;

create function public.decidir_linhas_importacao(p_chave uuid, p_importacao uuid, p_numeros int[], p_decisao text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v public.importacoes; v_qtd int;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'decidir_linhas_importacao',
    jsonb_build_object('i', p_importacao, 'n', p_numeros, 'd', p_decisao));
  if v_salvo is not null then return v_salvo; end if;
  v := privado.importacao_aberta(p_importacao);
  if p_decisao is null or p_decisao not in ('criar', 'atualizar', 'somar_estoque', 'ignorar')
     or (v.tipo = 'clientes' and p_decisao = 'somar_estoque') then
    raise exception 'DECISAO_INVALIDA' using errcode = 'P0001';
  end if;
  if p_decisao in ('atualizar', 'somar_estoque') and exists (
       select 1 from public.importacao_linhas
        where importacao_id = p_importacao and numero = any(p_numeros) and registro_existente_id is null) then
    raise exception 'DECISAO_INVALIDA' using errcode = 'P0001';
  end if;
  update public.importacao_linhas set decisao = p_decisao where importacao_id = p_importacao and numero = any(p_numeros);
  get diagnostics v_qtd = row_count;
  return privado.concluir_operacao(p_chave, jsonb_build_object('alteradas', v_qtd));
end $$;

-- ============ CONCLUIR ============
create function public.concluir_importacao(p_chave uuid, p_importacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v public.importacoes; l record; v_r jsonb;
  v_id uuid; v_qtd int; v_dados jsonb; v_prod public.produtos; v_cli public.clientes; v_valor bigint; v_saldo jsonb;
  v_criados int := 0; v_atualizados int := 0; v_somados int := 0; v_ignorados int := 0; v_numero int;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'concluir_importacao', jsonb_build_object('i', p_importacao));
  if v_salvo is not null then return v_salvo; end if;
  v := privado.importacao_aberta(p_importacao);
  if not exists (select 1 from public.importacao_linhas where importacao_id = p_importacao and decisao <> 'ignorar') then
    raise exception 'NADA_PARA_IMPORTAR' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.importacao_linhas where importacao_id = p_importacao
              and decisao <> 'ignorar' and jsonb_array_length(problemas) > 0) then
    raise exception 'LINHAS_COM_PROBLEMA' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.importacao_linhas where importacao_id = p_importacao and decisao = 'pendente') then
    raise exception 'DECISAO_PENDENTE' using errcode = 'P0001';
  end if;

  begin
    for l in select * from public.importacao_linhas where importacao_id = p_importacao order by numero loop
      v_numero := l.numero; v_r := null; v_id := null;
      if l.decisao = 'ignorar' then v_ignorados := v_ignorados + 1; continue; end if;
      if v.tipo = 'produtos' then
        v_qtd := coalesce((l.dados ->> 'quantidade')::int, 0);
        if v_qtd < 0 then raise exception 'QUANTIDADE_INVALIDA' using errcode = 'P0001'; end if;
        if l.decisao = 'criar' then
          -- O estoque inicial entra aqui, já marcado com a importação (movimentos não se alteram depois).
          v_id := (public.salvar_produto(gen_random_uuid(), privado.dados_produto(l.dados), null, 0) ->> 'id')::uuid;
          update public.produtos set importacao_id = p_importacao where id = v_id;
          if v_qtd > 0 then
            insert into public.movimentos_estoque (produto_id, tipo, quantidade, importacao_id, motivo, criado_por)
            values (v_id, 'estoque_inicial', v_qtd, p_importacao, 'Importação de planilha', v_perfil);
          end if;
          v_r := jsonb_build_object('acao', 'criado'); v_criados := v_criados + 1;
        elsif l.decisao = 'somar_estoque' then
          v_id := l.registro_existente_id;
          if v_qtd < 1 then raise exception 'QUANTIDADE_INVALIDA' using errcode = 'P0001'; end if;
          perform 1 from public.produtos where id = v_id for update;
          if not found then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
          insert into public.movimentos_estoque (produto_id, tipo, quantidade, importacao_id, motivo, criado_por)
          values (v_id, 'entrada', v_qtd, p_importacao, 'Importação de planilha', v_perfil);
          v_r := jsonb_build_object('acao', 'somado', 'quantidade', v_qtd); v_somados := v_somados + 1;
        else -- atualizar: só os campos preenchidos na planilha; quantidade não muda (16.5)
          v_id := l.registro_existente_id;
          select * into v_prod from public.produtos where id = v_id for update;
          if v_prod.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
          v_r := jsonb_build_object('acao', 'atualizado', 'antes', privado.campos_produto(v_prod));
          v_dados := privado.campos_produto(v_prod) || privado.dados_produto(l.dados);
          perform public.salvar_produto(gen_random_uuid(), v_dados, v_id);
          select * into v_prod from public.produtos where id = v_id;
          v_r := v_r || jsonb_build_object('depois', privado.campos_produto(v_prod));
          v_atualizados := v_atualizados + 1;
        end if;
      else
        v_valor := coalesce((l.dados ->> 'valor_devido')::bigint, 0);
        v_dados := jsonb_strip_nulls(l.dados - 'valor_devido' - 'vencimento');
        if l.decisao = 'criar' then
          v_id := (public.salvar_cliente(gen_random_uuid(), v_dados, null) ->> 'id')::uuid;
          update public.clientes set importacao_id = p_importacao where id = v_id;
          v_r := jsonb_build_object('acao', 'criado'); v_criados := v_criados + 1;
        else
          v_id := l.registro_existente_id;
          select * into v_cli from public.clientes where id = v_id for update;
          if v_cli.id is null or v_cli.anonimizado_em is not null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
          v_r := jsonb_build_object('acao', 'atualizado', 'antes', privado.campos_cliente(v_cli));
          perform public.salvar_cliente(gen_random_uuid(), privado.campos_cliente(v_cli) || v_dados, v_id);
          select * into v_cli from public.clientes where id = v_id;
          v_r := v_r || jsonb_build_object('depois', privado.campos_cliente(v_cli));
          v_atualizados := v_atualizados + 1;
        end if;
        if v_valor > 0 then
          v_saldo := public.registrar_saldo_anterior(gen_random_uuid(), v_id, v_valor, privado.hoje(),
            jsonb_build_array(jsonb_build_object('valor', v_valor,
              'vencimento', coalesce(nullif(l.dados ->> 'vencimento', '')::date, privado.hoje()))),
            'Saldo trazido da agenda (importação)');
          v_r := v_r || jsonb_build_object('saldo_id', v_saldo ->> 'id');
        end if;
      end if;
      update public.importacao_linhas set registro_criado_id = v_id, resultado = v_r
       where importacao_id = p_importacao and numero = l.numero;
    end loop;
  exception when others then
    raise exception '%', sqlerrm using errcode = 'P0001', detail = 'linha ' || v_numero;
  end;

  update public.importacoes set status = 'concluida', concluida_em = now() where id = p_importacao;
  v_r := jsonb_build_object('criados', v_criados, 'atualizados', v_atualizados, 'somados', v_somados, 'ignorados', v_ignorados);
  perform privado.auditar(v_perfil, 'importacao.concluida', 'importacoes', p_importacao, null, v_r);
  return privado.concluir_operacao(p_chave, v_r);
end $$;

-- ============ DESFAZER (16.7) ============
-- Remove o que a importação criou e ainda não foi usado; o que já foi usado fica, com o motivo.
create function public.desfazer_importacao(p_chave uuid, p_importacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v public.importacoes; l record; v_resumo public.vendas_resumo;
  v_prod public.produtos; v_cli public.clientes; v_qtd int; v_mantidos jsonb := '[]'; v_desfeitos int := 0;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'desfazer_importacao', jsonb_build_object('i', p_importacao));
  if v_salvo is not null then return v_salvo; end if;
  select * into v from public.importacoes where id = p_importacao for update;
  if v.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if v.status <> 'concluida' then raise exception 'IMPORTACAO_NAO_CONCLUIDA' using errcode = 'P0001'; end if;

  for l in select * from public.importacao_linhas where importacao_id = p_importacao and resultado is not null
            order by numero desc loop
    if v.tipo = 'produtos' then
      select * into v_prod from public.produtos where id = l.registro_criado_id for update;
      if v_prod.id is null then continue; end if;
      if l.resultado ->> 'acao' = 'criado' then
        if privado.produto_sem_uso(v_prod.id) then
          perform set_config('privado.manutencao', 'sim', true);
          delete from public.movimentos_estoque where produto_id = v_prod.id;
          delete from public.produtos where id = v_prod.id;
          perform set_config('privado.manutencao', '', true);
          v_desfeitos := v_desfeitos + 1;
        else
          v_mantidos := v_mantidos || jsonb_build_object('linha', l.numero, 'nome', v_prod.nome, 'motivo', 'ja_vendido');
        end if;
      elsif l.resultado ->> 'acao' = 'somado' then
        v_qtd := (l.resultado ->> 'quantidade')::int;
        if v_prod.quantidade >= v_qtd then
          insert into public.movimentos_estoque (produto_id, tipo, quantidade, importacao_id, motivo, criado_por)
          values (v_prod.id, 'ajuste', -v_qtd, p_importacao, 'Importação desfeita', v_perfil);
          v_desfeitos := v_desfeitos + 1;
        else
          v_mantidos := v_mantidos || jsonb_build_object('linha', l.numero, 'nome', v_prod.nome, 'motivo', 'estoque_ja_usado');
        end if;
      else
        if privado.campos_produto(v_prod) = l.resultado -> 'depois' then
          perform public.salvar_produto(gen_random_uuid(), l.resultado -> 'antes', v_prod.id);
          v_desfeitos := v_desfeitos + 1;
        else
          v_mantidos := v_mantidos || jsonb_build_object('linha', l.numero, 'nome', v_prod.nome, 'motivo', 'alterado_depois');
        end if;
      end if;
    else
      select * into v_cli from public.clientes where id = l.registro_criado_id for update;
      if v_cli.id is null then continue; end if;
      if l.resultado ? 'saldo_id' then
        select * into v_resumo from public.vendas_resumo where id = (l.resultado ->> 'saldo_id')::uuid;
        if v_resumo.status <> 'cancelada' and v_resumo.pago = 0 then
          perform privado.cancelar_interno(v_perfil, v_resumo.id, 'anular', null, 'Importação desfeita');
        elsif v_resumo.status <> 'cancelada' then
          v_mantidos := v_mantidos || jsonb_build_object('linha', l.numero, 'nome', v_cli.nome, 'motivo', 'saldo_ja_pago');
          continue;
        end if;
      end if;
      if l.resultado ->> 'acao' = 'criado' then
        if exists (select 1 from public.vendas where cliente_id = v_cli.id and status <> 'cancelada')
           or exists (select 1 from public.creditos_cliente where cliente_id = v_cli.id) then
          v_mantidos := v_mantidos || jsonb_build_object('linha', l.numero, 'nome', v_cli.nome, 'motivo', 'ja_comprou');
        elsif exists (select 1 from public.vendas where cliente_id = v_cli.id) then
          update public.clientes set ativo = false where id = v_cli.id;  -- guarda o histórico do saldo anulado
          v_desfeitos := v_desfeitos + 1;
        else
          delete from public.clientes where id = v_cli.id;
          v_desfeitos := v_desfeitos + 1;
        end if;
      elsif privado.campos_cliente(v_cli) = l.resultado -> 'depois' then
        perform public.salvar_cliente(gen_random_uuid(), l.resultado -> 'antes', v_cli.id);
        v_desfeitos := v_desfeitos + 1;
      else
        v_mantidos := v_mantidos || jsonb_build_object('linha', l.numero, 'nome', v_cli.nome, 'motivo', 'alterado_depois');
      end if;
    end if;
  end loop;

  update public.importacoes set status = 'desfeita', desfeita_em = now() where id = p_importacao;
  perform privado.auditar(v_perfil, 'importacao.desfeita', 'importacoes', p_importacao, null,
    jsonb_build_object('desfeitos', v_desfeitos, 'mantidos', v_mantidos));
  return privado.concluir_operacao(p_chave, jsonb_build_object('desfeitos', v_desfeitos, 'mantidos', v_mantidos));
end $$;

create function public.descartar_importacao(p_chave uuid, p_importacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'descartar_importacao', jsonb_build_object('i', p_importacao));
  if v_salvo is not null then return v_salvo; end if;
  perform privado.importacao_aberta(p_importacao);
  delete from public.importacao_linhas where importacao_id = p_importacao;
  update public.importacoes set status = 'descartada' where id = p_importacao;
  perform privado.auditar(v_perfil, 'importacao.descartada', 'importacoes', p_importacao, null, null);
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_importacao));
end $$;

-- "Você tem uma planilha em revisão" (16.3).
create function public.importacao_em_revisao() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v public.importacoes;
begin
  select * into v from public.importacoes where status = 'em_revisao' order by criado_em desc limit 1;
  if v.id is null then return null; end if;
  return to_jsonb(v) || (select jsonb_build_object('linhas', count(*),
    'com_problema', count(*) filter (where jsonb_array_length(problemas) > 0),
    'pendentes', count(*) filter (where decisao = 'pendente'))
    from public.importacao_linhas where importacao_id = v.id);
end $$;

-- ============ PERMISSÕES ============
revoke all on function privado.importacao_aberta(uuid), privado.categoria_por_nome(text), privado.fornecedor_por_nome(text),
  privado.dados_produto(jsonb), privado.campos_produto(public.produtos), privado.campos_cliente(public.clientes)
  from public, anon, authenticated;
revoke all on function public.iniciar_importacao(uuid, text, text), public.salvar_linhas_importacao(uuid, uuid, jsonb),
  public.analisar_repetidos(uuid, uuid), public.decidir_linhas_importacao(uuid, uuid, int[], text),
  public.concluir_importacao(uuid, uuid), public.desfazer_importacao(uuid, uuid), public.descartar_importacao(uuid, uuid),
  public.importacao_em_revisao() from public, anon;
grant execute on function public.iniciar_importacao(uuid, text, text), public.salvar_linhas_importacao(uuid, uuid, jsonb),
  public.analisar_repetidos(uuid, uuid), public.decidir_linhas_importacao(uuid, uuid, int[], text),
  public.concluir_importacao(uuid, uuid), public.desfazer_importacao(uuid, uuid), public.descartar_importacao(uuid, uuid),
  public.importacao_em_revisao() to authenticated;
