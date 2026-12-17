-- Fase 1 · Catálogo e clientes: RF-06 a RF-16, RF-18 e auditoria (11.4, 10.1, 10.6).
-- Toda escrita passa por estas funções, com chave única (11.4, item 3).

-- ============ APOIO ============

-- Idempotência (11.4, item 3). Devolve o resultado salvo se a chave já foi usada com a mesma entrada;
-- NULL se a operação é nova. Duas chamadas simultâneas: a segunda espera a primeira pelo índice único.
create function privado.iniciar_operacao(p_chave uuid, p_operacao text, p_entrada jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_resumo text := md5(p_operacao || ':' || coalesce(p_entrada::text, '')); r record;
begin
  if p_chave is null then raise exception 'CHAVE_AUSENTE' using errcode = 'P0001'; end if;
  insert into privado.operacoes (chave, operacao, resumo_entrada) values (p_chave, p_operacao, v_resumo)
  on conflict (chave) do nothing;
  if found then return null; end if;
  select * into r from privado.operacoes where chave = p_chave;
  if r.resumo_entrada <> v_resumo then raise exception 'CHAVE_REUTILIZADA' using errcode = 'P0001'; end if;
  return r.resultado;
end $$;

create function privado.concluir_operacao(p_chave uuid, p_resultado jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  update privado.operacoes set resultado = p_resultado where chave = p_chave returning resultado
$$;

-- RN-28: quem, quando, antes e depois.
create function privado.auditar(p_perfil uuid, p_acao text, p_entidade text, p_id uuid, p_antes jsonb, p_depois jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.auditoria (perfil_id, acao, entidade, entidade_id, antes, depois)
  values (p_perfil, p_acao, p_entidade, p_id, p_antes, p_depois)
$$;

-- Texto opcional: espaços nas pontas saem; vazio vira NULL.
create function privado.texto(p jsonb, campo text) returns text
language sql immutable set search_path = '' as $$
  select nullif(trim(p ->> campo), '')
$$;

-- ============ CATEGORIAS E FORNECEDORES (RF-08) ============

create function public.salvar_categoria(p_chave uuid, p_dados jsonb, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_id uuid;
  v_nome text := privado.texto(p_dados, 'nome');
  v_pai uuid := nullif(p_dados ->> 'categoria_pai_id', '')::uuid;
  v_ativa boolean := coalesce((p_dados ->> 'ativa')::boolean, true);
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_categoria', jsonb_build_object('d', p_dados, 'id', p_id));
  if v_salvo is not null then return v_salvo; end if;
  if v_nome is null or length(v_nome) > 40 then raise exception 'NOME_INVALIDO' using errcode = 'P0001'; end if;
  -- Dois níveis: a mãe não pode ter mãe, e quem tem filhas não pode virar filha.
  if v_pai is not null then
    if not exists (select 1 from public.categorias where id = v_pai and categoria_pai_id is null) then
      raise exception 'CATEGORIA_MAE_INVALIDA' using errcode = 'P0001';
    end if;
    if p_id is not null and (v_pai = p_id or exists (select 1 from public.categorias where categoria_pai_id = p_id)) then
      raise exception 'CATEGORIA_MAE_INVALIDA' using errcode = 'P0001';
    end if;
  end if;
  if exists (select 1 from public.categorias
              where privado.normalizar(nome) = privado.normalizar(v_nome)
                and categoria_pai_id is not distinct from v_pai and id is distinct from p_id) then
    raise exception 'CATEGORIA_REPETIDA' using errcode = 'P0001';
  end if;
  if p_id is null then
    insert into public.categorias (nome, categoria_pai_id, ordem, ativa)
    values (v_nome, v_pai, coalesce((select max(ordem) + 1 from public.categorias where categoria_pai_id is not distinct from v_pai), 1), v_ativa)
    returning id into v_id;
  else
    update public.categorias set nome = v_nome, categoria_pai_id = v_pai, ativa = v_ativa where id = p_id returning id into v_id;
    if v_id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_id));
end $$;

create function public.salvar_fornecedor(p_chave uuid, p_dados jsonb, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_id uuid;
  v_nome text := privado.texto(p_dados, 'nome');
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_fornecedor', jsonb_build_object('d', p_dados, 'id', p_id));
  if v_salvo is not null then return v_salvo; end if;
  if v_nome is null or length(v_nome) > 80 then raise exception 'NOME_INVALIDO' using errcode = 'P0001'; end if;
  if exists (select 1 from public.fornecedores where privado.normalizar(nome) = privado.normalizar(v_nome) and id is distinct from p_id) then
    raise exception 'FORNECEDOR_REPETIDO' using errcode = 'P0001';
  end if;
  if p_id is null then
    insert into public.fornecedores (nome, telefone, observacoes)
    values (v_nome, privado.texto(p_dados, 'telefone'), privado.texto(p_dados, 'observacoes')) returning id into v_id;
  else
    update public.fornecedores set nome = v_nome, telefone = privado.texto(p_dados, 'telefone'),
      observacoes = privado.texto(p_dados, 'observacoes'), ativo = coalesce((p_dados ->> 'ativo')::boolean, true)
     where id = p_id returning id into v_id;
    if v_id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_id));
end $$;

-- ============ PRODUTOS (RF-06, RF-10, RF-12) ============

create function public.salvar_produto(p_chave uuid, p_dados jsonb, p_id uuid default null, p_quantidade_inicial int default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antes public.produtos; v_id uuid; v_codigo text;
  v_nome text := privado.texto(p_dados, 'nome');
  v_categoria uuid := nullif(p_dados ->> 'categoria_id', '')::uuid;
  v_preco bigint := (p_dados ->> 'preco_venda')::bigint;
  v_custo bigint := (p_dados ->> 'preco_custo')::bigint;
  v_minimo int := (p_dados ->> 'estoque_minimo')::int;
  v_fornecedor uuid := nullif(p_dados ->> 'fornecedor_id', '')::uuid;
  v_cod text := privado.texto(p_dados, 'codigo');
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_produto',
    jsonb_build_object('d', p_dados, 'id', p_id, 'q', p_quantidade_inicial));
  if v_salvo is not null then return v_salvo; end if;

  if v_nome is null or length(v_nome) < 2 or length(v_nome) > 120 then raise exception 'NOME_INVALIDO' using errcode = 'P0001'; end if;
  if v_categoria is null or not exists (select 1 from public.categorias where id = v_categoria) then
    raise exception 'CATEGORIA_INVALIDA' using errcode = 'P0001';
  end if;
  if v_preco is null or v_preco <= 0 then raise exception 'PRECO_INVALIDO' using errcode = 'P0001'; end if;
  if v_custo is not null and v_custo < 0 then raise exception 'CUSTO_INVALIDO' using errcode = 'P0001'; end if;
  if v_minimo is not null and v_minimo < 1 then raise exception 'MINIMO_INVALIDO' using errcode = 'P0001'; end if;
  if v_fornecedor is not null and not exists (select 1 from public.fornecedores where id = v_fornecedor) then
    raise exception 'FORNECEDOR_INVALIDO' using errcode = 'P0001';
  end if;
  if v_cod is not null and (length(v_cod) > 30 or exists (
      select 1 from public.produtos where privado.normalizar(codigo) = privado.normalizar(v_cod) and id is distinct from p_id)) then
    raise exception 'CODIGO_REPETIDO' using errcode = 'P0001';  -- RN-25
  end if;

  if p_id is null then
    if p_quantidade_inicial is null or p_quantidade_inicial < 0 then raise exception 'QUANTIDADE_INVALIDA' using errcode = 'P0001'; end if;
    insert into public.produtos (nome, categoria_id, codigo, preco_venda, preco_custo, estoque_minimo,
                                 tamanho, material, descricao, observacoes, fornecedor_id)
    values (v_nome, v_categoria, coalesce(v_cod, nextval('public.produto_codigo_seq')::text), v_preco, v_custo, v_minimo,
            privado.texto(p_dados, 'tamanho'), privado.texto(p_dados, 'material'),
            privado.texto(p_dados, 'descricao'), privado.texto(p_dados, 'observacoes'), v_fornecedor)
    returning id, codigo into v_id, v_codigo;
    if p_quantidade_inicial > 0 then  -- RN-01: a quantidade nasce de um movimento
      insert into public.movimentos_estoque (produto_id, tipo, quantidade, custo_unitario, criado_por)
      values (v_id, 'estoque_inicial', p_quantidade_inicial, v_custo, v_perfil);
    end if;
  else
    select * into v_antes from public.produtos where id = p_id for update;
    if v_antes.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
    update public.produtos set nome = v_nome, categoria_id = v_categoria, codigo = coalesce(v_cod, v_antes.codigo),
      preco_venda = v_preco, preco_custo = v_custo, estoque_minimo = v_minimo,
      tamanho = privado.texto(p_dados, 'tamanho'), material = privado.texto(p_dados, 'material'),
      descricao = privado.texto(p_dados, 'descricao'), observacoes = privado.texto(p_dados, 'observacoes'),
      fornecedor_id = v_fornecedor, atualizado_em = now()
     where id = p_id returning id, codigo into v_id, v_codigo;
    if v_antes.preco_venda <> v_preco or v_antes.preco_custo is distinct from v_custo then  -- RN-28
      perform privado.auditar(v_perfil, 'produto.preco_alterado', 'produtos', v_id,
        jsonb_build_object('preco_venda', v_antes.preco_venda, 'preco_custo', v_antes.preco_custo),
        jsonb_build_object('preco_venda', v_preco, 'preco_custo', v_custo));
    end if;
  end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_id, 'codigo', v_codigo));
end $$;

-- Arquivar e trazer de volta (RN-24).
create function public.arquivar_produto(p_chave uuid, p_id uuid, p_arquivar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'arquivar_produto', jsonb_build_object('id', p_id, 'a', p_arquivar));
  if v_salvo is not null then return v_salvo; end if;
  update public.produtos set ativo = not p_arquivar, atualizado_em = now() where id = p_id;
  if not found then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_id, 'ativo', not p_arquivar));
end $$;

-- Produto sem uso: só o estoque inicial, sem venda, devolução ou ajuste (RN-05, RN-24, CA-05).
create function privado.produto_sem_uso(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.movimentos_estoque where produto_id = p_id and tipo <> 'estoque_inicial')
     and not exists (select 1 from public.venda_itens where produto_id = p_id)
$$;

create function public.excluir_produto(p_chave uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_antes public.produtos;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'excluir_produto', jsonb_build_object('id', p_id));
  if v_salvo is not null then return v_salvo; end if;
  select * into v_antes from public.produtos where id = p_id for update;
  if v_antes.id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if not privado.produto_sem_uso(p_id) then raise exception 'PRODUTO_COM_HISTORICO' using errcode = 'P0001'; end if;
  perform set_config('privado.manutencao', 'sim', true);
  delete from public.movimentos_estoque where produto_id = p_id;
  delete from public.produtos where id = p_id;
  perform set_config('privado.manutencao', '', true);
  perform privado.auditar(v_perfil, 'produto.excluido', 'produtos', p_id, to_jsonb(v_antes), null);
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_id, 'excluido', true));
end $$;

-- Caminhos das fotos, gravados depois do envio (RF-09). Nome nunca reutilizado (18.4).
create function public.definir_imagem_produto(p_chave uuid, p_id uuid, p_imagem text, p_miniatura text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'definir_imagem_produto',
    jsonb_build_object('id', p_id, 'i', p_imagem, 'm', p_miniatura));
  if v_salvo is not null then return v_salvo; end if;
  if p_imagem is null or p_miniatura is null
     or p_imagem !~ ('^' || p_id::text || '/[0-9a-f-]{36}\.(webp|jpg)$')
     or p_miniatura !~ ('^' || p_id::text || '/[0-9a-f-]{36}-mini\.(webp|jpg)$') then
    raise exception 'FOTO_INVALIDA' using errcode = 'P0001';
  end if;
  update public.produtos set imagem_path = p_imagem, miniatura_path = p_miniatura, atualizado_em = now() where id = p_id;
  if not found then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_id));
end $$;

-- ============ ESTOQUE (RF-12, RF-13, RN-27) ============
-- p_tipo: 'entrada' (chegou mais), 'perda' (perdi ou quebrou), 'contagem' (contei e está diferente).
-- Na contagem, p_quantidade é o total contado e p_quantidade_vista é o que a tela mostrava (CA-06).
create function public.ajustar_estoque(p_chave uuid, p_produto uuid, p_tipo text, p_quantidade int,
  p_quantidade_vista int, p_custo bigint default null, p_motivo text default null, p_confirmado boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_atual int; v_dif int; v_tipo text;
  v_motivo text := nullif(trim(p_motivo), '');
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'ajustar_estoque', jsonb_build_object('p', p_produto, 't', p_tipo,
    'q', p_quantidade, 'v', p_quantidade_vista, 'c', p_custo, 'm', p_motivo, 'ok', p_confirmado));
  if v_salvo is not null then return v_salvo; end if;
  select quantidade into v_atual from public.produtos where id = p_produto for update;
  if v_atual is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if p_quantidade_vista is distinct from v_atual then raise exception 'ESTOQUE_MUDOU' using errcode = 'P0001'; end if;
  if p_custo is not null and p_custo < 0 then raise exception 'CUSTO_INVALIDO' using errcode = 'P0001'; end if;

  if p_tipo = 'entrada' then
    if p_quantidade is null or p_quantidade < 1 then raise exception 'QUANTIDADE_INVALIDA' using errcode = 'P0001'; end if;
    v_dif := p_quantidade; v_tipo := 'entrada';
  elsif p_tipo = 'perda' then
    if p_quantidade is null or p_quantidade < 1 then raise exception 'QUANTIDADE_INVALIDA' using errcode = 'P0001'; end if;
    if p_quantidade > v_atual then raise exception 'ESTOQUE_INSUFICIENTE' using errcode = 'P0001'; end if;
    if v_motivo is null then raise exception 'MOTIVO_OBRIGATORIO' using errcode = 'P0001'; end if;
    v_dif := -p_quantidade; v_tipo := 'perda';
  elsif p_tipo = 'contagem' then
    if p_quantidade is null or p_quantidade < 0 then raise exception 'QUANTIDADE_INVALIDA' using errcode = 'P0001'; end if;
    v_dif := p_quantidade - v_atual; v_tipo := 'ajuste';
    if v_dif = 0 then raise exception 'NADA_MUDOU' using errcode = 'P0001'; end if;
  else
    raise exception 'TIPO_INVALIDO' using errcode = 'P0001';
  end if;

  if abs(v_dif) >= 10 and not coalesce(p_confirmado, false) then  -- RN-27
    raise exception 'CONFIRMACAO_NECESSARIA' using errcode = 'P0001';
  end if;
  insert into public.movimentos_estoque (produto_id, tipo, quantidade, custo_unitario, motivo, criado_por)
  values (p_produto, v_tipo, v_dif, case when v_tipo = 'entrada' then p_custo end, v_motivo, v_perfil);
  if abs(v_dif) >= 10 then  -- RN-28: tudo que exige confirmação fica na auditoria
    perform privado.auditar(v_perfil, 'estoque.ajustado', 'produtos', p_produto,
      jsonb_build_object('quantidade', v_atual), jsonb_build_object('quantidade', v_atual + v_dif, 'tipo', v_tipo, 'motivo', v_motivo));
  end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('de', v_atual, 'para', v_atual + v_dif));
end $$;

-- ============ LEITURA DE PRODUTOS (RF-07, RF-14, RF-15) ============

-- Palavras soltas, sem acento: cada parte precisa aparecer, em qualquer ordem (RF-07, CA-04).
create function privado.casa_busca(p_busca text, p_texto text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(p_busca like '%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%'), true)
    from unnest(regexp_split_to_array(privado.normalizar(trim(coalesce(p_texto, ''))), '\s+')) w
   where w <> ''
$$;

-- p_situacao: 'ativos', 'acabando' (RN-12), 'acabou', 'arquivados'. Cursor (nome, id), nunca offset.
create function public.buscar_produtos(p_texto text default null, p_categoria uuid default null,
  p_situacao text default 'ativos', p_cursor_nome text default null, p_cursor_id uuid default null, p_limite int default 30)
returns table (id uuid, nome text, codigo text, categoria text, tamanho text, preco_venda bigint,
               quantidade int, estoque_minimo int, miniatura_path text, ativo boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select p.id, p.nome, p.codigo, c.nome, p.tamanho, p.preco_venda, p.quantidade, p.estoque_minimo, p.miniatura_path, p.ativo
    from public.produtos p join public.categorias c on c.id = p.categoria_id
   where privado.casa_busca(p.busca, p_texto)
     and (p_categoria is null or p.categoria_id = p_categoria or c.categoria_pai_id = p_categoria)
     and case coalesce(p_situacao, 'ativos')
           when 'arquivados' then not p.ativo
           when 'acabando' then p.ativo and p.estoque_minimo is not null and p.quantidade > 0 and p.quantidade <= p.estoque_minimo
           when 'acabou' then p.ativo and p.quantidade = 0
           else p.ativo end
     and (p_cursor_nome is null or (p.nome, p.id) > (p_cursor_nome, p_cursor_id))
   order by p.nome, p.id
   limit least(greatest(coalesce(p_limite, 30), 1), 100);
end $$;

-- Sugestões já usadas para nome, tamanho e material (7.3).
create function public.sugestoes_produto(p_campo text, p_texto text default null) returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  if p_campo not in ('nome', 'tamanho', 'material') then raise exception 'CAMPO_INVALIDO' using errcode = 'P0001'; end if;
  return query execute format(
    'select v from (select distinct %1$I as v from public.produtos where %1$I is not null) x
      where privado.casa_busca(privado.normalizar(v), $1) order by v limit 8', p_campo) using p_texto;
end $$;

-- Detalhe e histórico em linguagem simples (RF-15). O saldo depois de cada movimento vem da soma acumulada.
create function public.detalhe_produto(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.exigir_perfil();
  select to_jsonb(p) - 'busca' || jsonb_build_object(
      'categoria', c.nome, 'categoria_pai_id', c.categoria_pai_id,
      'fornecedor', f.nome,
      'pode_excluir', privado.produto_sem_uso(p.id),
      'historico', coalesce((
        select jsonb_agg(h order by h.criado_em desc, h.id desc) from (
          select m.id, m.tipo, m.quantidade, m.motivo, m.data, m.criado_em,
                 sum(m.quantidade) over (order by m.criado_em, m.id) as ficaram,
                 cl.nome as cliente
            from public.movimentos_estoque m
            left join public.venda_itens vi on vi.id = m.venda_item_id
            left join public.vendas ve on ve.id = vi.venda_id
            left join public.clientes cl on cl.id = ve.cliente_id
           where m.produto_id = p.id) h), '[]'::jsonb))
    into v
    from public.produtos p join public.categorias c on c.id = p.categoria_id
    left join public.fornecedores f on f.id = p.fornecedor_id
   where p.id = p_id;
  if v is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  return v;
end $$;

-- ============ CLIENTES (RF-16, RF-18, RN-26) ============

create function public.salvar_cliente(p_chave uuid, p_dados jsonb, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb; v_id uuid;
  v_nome text := privado.texto(p_dados, 'nome');
  v_tel text := privado.texto(p_dados, 'telefone');
  v_whats text := privado.texto(p_dados, 'whatsapp');
  v_email text := privado.texto(p_dados, 'email');
  v_dia int := (p_dados ->> 'aniversario_dia')::int;
  v_mes int := (p_dados ->> 'aniversario_mes')::int;
  v_ano int := (p_dados ->> 'aniversario_ano')::int;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'salvar_cliente', jsonb_build_object('d', p_dados, 'id', p_id));
  if v_salvo is not null then return v_salvo; end if;
  if v_nome is null or length(v_nome) < 2 or length(v_nome) > 120 then raise exception 'NOME_INVALIDO' using errcode = 'P0001'; end if;
  if (v_tel is not null and v_tel !~ '^[0-9]{10,15}$') or (v_whats is not null and v_whats !~ '^[0-9]{10,15}$') then
    raise exception 'TELEFONE_INVALIDO' using errcode = 'P0001';
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'EMAIL_INVALIDO' using errcode = 'P0001'; end if;
  if (v_dia is null) <> (v_mes is null) or (v_ano is not null and v_dia is null) then
    raise exception 'ANIVERSARIO_INVALIDO' using errcode = 'P0001';
  end if;
  if v_dia is not null and (v_mes not between 1 and 12 or v_dia < 1
      or v_dia > extract(day from (make_date(coalesce(v_ano, 2000), v_mes, 1) + interval '1 month - 1 day'))
      or (v_ano is not null and v_ano not between 1900 and extract(year from privado.hoje()))) then
    raise exception 'ANIVERSARIO_INVALIDO' using errcode = 'P0001';
  end if;
  if p_id is null then
    insert into public.clientes (nome, telefone, whatsapp, email, aniversario_dia, aniversario_mes, aniversario_ano,
                                 endereco, observacoes, aceita_mensagens)
    values (v_nome, v_tel, v_whats, v_email, v_dia, v_mes, v_ano, privado.texto(p_dados, 'endereco'),
            privado.texto(p_dados, 'observacoes'), coalesce((p_dados ->> 'aceita_mensagens')::boolean, true))
    returning id into v_id;
  else
    update public.clientes set nome = v_nome, telefone = v_tel, whatsapp = v_whats, email = v_email,
      aniversario_dia = v_dia, aniversario_mes = v_mes, aniversario_ano = v_ano,
      endereco = privado.texto(p_dados, 'endereco'), observacoes = privado.texto(p_dados, 'observacoes'),
      aceita_mensagens = coalesce((p_dados ->> 'aceita_mensagens')::boolean, true), atualizado_em = now()
     where id = p_id and anonimizado_em is null returning id into v_id;
    if v_id is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', v_id));
end $$;

create function public.arquivar_cliente(p_chave uuid, p_id uuid, p_arquivar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_salvo jsonb;
begin
  v_salvo := privado.iniciar_operacao(p_chave, 'arquivar_cliente', jsonb_build_object('id', p_id, 'a', p_arquivar));
  if v_salvo is not null then return v_salvo; end if;
  update public.clientes set ativo = not p_arquivar, atualizado_em = now() where id = p_id;
  if not found then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  return privado.concluir_operacao(p_chave, jsonb_build_object('id', p_id, 'ativo', not p_arquivar));
end $$;

create function privado.saldo_cliente(p_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(saldo), 0)::bigint from public.vendas_resumo where cliente_id = p_id and status <> 'cancelada'
$$;

-- Lista de clientes com saldo. Busca por nome ou telefone (só dígitos também casam).
create function public.buscar_clientes(p_texto text default null, p_com_saldo boolean default false,
  p_arquivados boolean default false, p_cursor_nome text default null, p_cursor_id uuid default null, p_limite int default 30)
returns table (id uuid, nome text, telefone text, whatsapp text, saldo bigint, ativo boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select * from (
    select c.id, c.nome, c.telefone, c.whatsapp, privado.saldo_cliente(c.id) as saldo, c.ativo
      from public.clientes c
     where privado.casa_busca(c.busca, regexp_replace(coalesce(p_texto, ''), '[()\-.]', '', 'g'))
       and c.ativo = not coalesce(p_arquivados, false)
       and c.anonimizado_em is null
       and (p_cursor_nome is null or (c.nome, c.id) > (p_cursor_nome, p_cursor_id))) x
   where not coalesce(p_com_saldo, false) or x.saldo > 0
   order by x.nome, x.id
   limit least(greatest(coalesce(p_limite, 30), 1), 100);
end $$;

-- Até 5 possíveis repetidos: mesmo telefone ou nome muito parecido (RF-18, RN-26).
create function public.parecidos_cliente(p_nome text, p_telefone text default null, p_ignorar uuid default null)
returns table (id uuid, nome text, telefone text, motivo text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return query
  select c.id, c.nome, c.telefone,
         case when p_telefone is not null and (c.telefone = p_telefone or c.whatsapp = p_telefone) then 'telefone' else 'nome' end
    from public.clientes c
   where c.id is distinct from p_ignorar and c.anonimizado_em is null
     and ((nullif(p_telefone, '') is not null and (c.telefone = p_telefone or c.whatsapp = p_telefone))
       or (length(trim(coalesce(p_nome, ''))) >= 3
           and extensions.similarity(privado.normalizar(c.nome), privado.normalizar(p_nome)) >= 0.6))
   order by 4 desc, extensions.similarity(privado.normalizar(c.nome), privado.normalizar(coalesce(p_nome, ''))) desc
   limit 5;
end $$;

-- Ficha: dados e saldo. Compras e parcelas entram com as vendas (RF-17, Fase 2).
create function public.ficha_cliente(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.exigir_perfil();
  select to_jsonb(c) - 'busca' || jsonb_build_object('saldo', privado.saldo_cliente(c.id))
    into v from public.clientes c where c.id = p_id and c.anonimizado_em is null;
  if v is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  return v;
end $$;

-- ============ ACESSO ============
revoke all on function
  privado.iniciar_operacao(uuid, text, jsonb), privado.concluir_operacao(uuid, jsonb),
  privado.auditar(uuid, text, text, uuid, jsonb, jsonb), privado.texto(jsonb, text),
  privado.produto_sem_uso(uuid), privado.casa_busca(text, text), privado.saldo_cliente(uuid)
  from public, anon, authenticated;

revoke all on function
  public.salvar_categoria(uuid, jsonb, uuid), public.salvar_fornecedor(uuid, jsonb, uuid),
  public.salvar_produto(uuid, jsonb, uuid, int), public.arquivar_produto(uuid, uuid, boolean),
  public.excluir_produto(uuid, uuid), public.definir_imagem_produto(uuid, uuid, text, text),
  public.ajustar_estoque(uuid, uuid, text, int, int, bigint, text, boolean),
  public.buscar_produtos(text, uuid, text, text, uuid, int), public.sugestoes_produto(text, text),
  public.detalhe_produto(uuid), public.salvar_cliente(uuid, jsonb, uuid), public.arquivar_cliente(uuid, uuid, boolean),
  public.buscar_clientes(text, boolean, boolean, text, uuid, int), public.parecidos_cliente(text, text, uuid),
  public.ficha_cliente(uuid)
  from public, anon;
grant execute on function
  public.salvar_categoria(uuid, jsonb, uuid), public.salvar_fornecedor(uuid, jsonb, uuid),
  public.salvar_produto(uuid, jsonb, uuid, int), public.arquivar_produto(uuid, uuid, boolean),
  public.excluir_produto(uuid, uuid), public.definir_imagem_produto(uuid, uuid, text, text),
  public.ajustar_estoque(uuid, uuid, text, int, int, bigint, text, boolean),
  public.buscar_produtos(text, uuid, text, text, uuid, int), public.sugestoes_produto(text, text),
  public.detalhe_produto(uuid), public.salvar_cliente(uuid, jsonb, uuid), public.arquivar_cliente(uuid, uuid, boolean),
  public.buscar_clientes(text, boolean, boolean, text, uuid, int), public.parecidos_cliente(text, text, uuid),
  public.ficha_cliente(uuid)
  to authenticated;
