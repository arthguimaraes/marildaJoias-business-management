-- Fase 0 · Fundação. Base: MASTER_SPECIFICATION 11.3, sem alteração de nomes, restrições ou gatilhos.
-- Nunca edite esta migração depois de aplicada (24.2, item 10): crie outra.

-- ============ 1. BASE ============
create schema if not exists extensions;
create schema if not exists privado;            -- nunca exposto pela API
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm  with schema extensions;

create function privado.normalizar(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;

-- "Hoje" é sempre o dia em São Paulo, nunca o dia UTC do servidor.
create function privado.hoje() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

-- ============ 2. PESSOAS QUE USAM O SISTEMA E CONFIGURAÇÃO ============
create table public.perfis (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,                     -- sem FK para auth.users: permite restaurar em outro projeto
  nome text not null check (length(trim(nome)) between 1 and 80),
  papel text not null check (papel in ('dona', 'suporte')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create function privado.perfil_atual() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.perfis where auth_user_id = auth.uid() and ativo
$$;

create table public.configuracoes (
  id boolean primary key default true check (id), -- linha única
  nome_negocio text not null default 'Meu negócio',
  telefone_suporte text,
  desconto_alerta_percentual int not null default 20 check (desconto_alerta_percentual between 1 and 100),
  mensagem_cobranca text not null default 'Olá, {nome}! Passando para lembrar do valor de {valor}, com vencimento em {data}. Qualquer dúvida, me chame. Obrigada!',
  mensagem_comprovante text not null default 'Olá, {nome}! Obrigada pela compra.',
  atualizado_em timestamptz not null default now()
);

-- ============ 3. CATÁLOGO ============
create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 40),
  categoria_pai_id uuid references public.categorias(id) on delete restrict,
  ordem int not null default 0,
  ativa boolean not null default true,
  check (categoria_pai_id is distinct from id)
);
create unique index categorias_nome_unico on public.categorias
  (privado.normalizar(nome), coalesce(categoria_pai_id, '00000000-0000-0000-0000-000000000000'));

create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 80),
  telefone text, observacoes text,
  ativo boolean not null default true
);
create unique index fornecedores_nome_unico on public.fornecedores (privado.normalizar(nome));

create table public.importacoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('produtos', 'clientes')),
  nome_arquivo text not null,
  status text not null default 'em_revisao'
    check (status in ('em_revisao', 'concluida', 'desfeita', 'descartada')),
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now(),
  concluida_em timestamptz, desfeita_em timestamptz
);
create table public.importacao_linhas (
  importacao_id uuid not null references public.importacoes(id) on delete cascade,
  numero int not null,                          -- número da linha na planilha original
  original jsonb not null,                      -- exatamente o que veio
  dados jsonb not null,                         -- valores normalizados e corrigidos
  problemas jsonb not null default '[]',
  decisao text not null default 'pendente'
    check (decisao in ('pendente', 'criar', 'atualizar', 'somar_estoque', 'ignorar')),
  registro_existente_id uuid,                   -- possível duplicado
  registro_criado_id uuid,
  primary key (importacao_id, numero)
);

create sequence public.produto_codigo_seq start 1001;
create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  categoria_id uuid not null references public.categorias(id) on delete restrict,
  codigo text not null default nextval('public.produto_codigo_seq')::text check (length(trim(codigo)) between 1 and 30),
  preco_venda bigint not null check (preco_venda > 0),       -- centavos
  preco_custo bigint check (preco_custo >= 0),               -- NULL = não informado; nunca tratar como zero
  quantidade int not null default 0 check (quantidade >= 0), -- só muda por movimentos_estoque
  estoque_minimo int check (estoque_minimo >= 1),            -- NULL = peça única, não avisar
  tamanho text, material text, descricao text, observacoes text,
  fornecedor_id uuid references public.fornecedores(id) on delete restrict,
  imagem_path text, miniatura_path text,
  ativo boolean not null default true,
  importacao_id uuid references public.importacoes(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  busca text generated always as (
    privado.normalizar(nome || ' ' || codigo || ' ' || coalesce(tamanho, '') || ' ' || coalesce(material, ''))
  ) stored
);
create unique index produtos_codigo_unico on public.produtos (privado.normalizar(codigo));
create index produtos_busca on public.produtos using gin (busca extensions.gin_trgm_ops);
create index produtos_lista on public.produtos (ativo, nome, id);
create index produtos_categoria on public.produtos (categoria_id);

-- ============ 4. CLIENTES ============
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  telefone text check (telefone ~ '^[0-9]{10,15}$'),  -- só dígitos, com 55 na frente
  whatsapp text check (whatsapp ~ '^[0-9]{10,15}$'),
  email text check (email like '%_@_%'),
  aniversario_dia int check (aniversario_dia between 1 and 31),
  aniversario_mes int check (aniversario_mes between 1 and 12),
  aniversario_ano int check (aniversario_ano between 1900 and 2100), -- opcional
  endereco text, observacoes text,
  aceita_mensagens boolean not null default true,    -- novidades e aniversário; não vale para cobrança
  ativo boolean not null default true,
  anonimizado_em timestamptz,
  importacao_id uuid references public.importacoes(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  busca text generated always as (
    privado.normalizar(nome || ' ' || coalesce(telefone, '') || ' ' || coalesce(whatsapp, ''))
  ) stored,
  check ((aniversario_dia is null) = (aniversario_mes is null))
);
create index clientes_busca on public.clientes using gin (busca extensions.gin_trgm_ops);
create index clientes_lista on public.clientes (ativo, nome, id);
create index clientes_telefone on public.clientes (telefone);

-- ============ 5. VENDAS ============
create table public.formas_pagamento (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  tipo text not null check (tipo in ('dinheiro', 'pix', 'credito', 'debito', 'credito_cliente', 'outra')),
  taxa_pontos_base int not null default 0 check (taxa_pontos_base between 0 and 5000), -- 350 = 3,50%
  ordem int not null default 0,
  ativa boolean not null default true
);
create unique index formas_credito_cliente_unica on public.formas_pagamento (tipo) where tipo = 'credito_cliente';

create table public.vendas (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  tipo text not null default 'venda' check (tipo in ('venda', 'saldo_anterior')),
  cliente_id uuid references public.clientes(id) on delete restrict,
  data_venda date not null,
  status text not null default 'concluida' check (status in ('concluida', 'cancelada')),
  total bigint not null check (total >= 0),     -- centavos, já com desconto
  observacoes text,
  substitui_venda_id uuid unique references public.vendas(id), -- preenchido por "Corrigir venda"
  motivo_cancelamento text, cancelada_em timestamptz, cancelada_por uuid references public.perfis(id),
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now(),
  check (tipo = 'venda' or cliente_id is not null),
  check ((status = 'cancelada') = (cancelada_em is not null))
);
create index vendas_data on public.vendas (data_venda desc, numero desc);
create index vendas_cliente on public.vendas (cliente_id, data_venda desc);

create table public.venda_itens (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete restrict,
  produto_id uuid references public.produtos(id) on delete restrict, -- NULL = peça avulsa, sem estoque
  descricao text not null,                      -- fotografia do nome no momento da venda
  categoria_id uuid references public.categorias(id) on delete restrict,
  quantidade int not null check (quantidade > 0),
  preco_unitario bigint not null check (preco_unitario >= 0),
  custo_unitario bigint check (custo_unitario >= 0), -- fotografia; NULL = custo não informado
  desconto bigint not null default 0 check (desconto >= 0), -- parte do desconto da venda que coube a este item
  total bigint generated always as (quantidade * preco_unitario - desconto) stored check (total >= 0)
);
create index venda_itens_venda on public.venda_itens (venda_id);
create index venda_itens_produto on public.venda_itens (produto_id);

-- Toda venda tem parcelas cuja soma é o total. Venda à vista = uma parcela (numero 0) vencendo no dia.
-- Parcela não guarda "paga": isso é calculado (ver view parcelas_situacao).
create table public.parcelas (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete restrict,
  numero int not null check (numero >= 0),      -- 0 = entrada / à vista
  vencimento date not null,
  valor bigint not null check (valor > 0),
  unique (venda_id, numero)
);
create index parcelas_vencimento on public.parcelas (vencimento);

create table public.recebimentos (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete restrict,
  natureza text not null check (natureza in ('recebimento', 'reembolso')),
  valor bigint not null check (valor > 0),      -- sempre positivo; a natureza dá o sinal
  data date not null,
  forma_pagamento_id uuid not null references public.formas_pagamento(id) on delete restrict,
  parcelas_cartao int check (parcelas_cartao between 1 and 24), -- informativo
  taxa bigint not null default 0 check (taxa >= 0), -- fotografia da taxa da maquininha, em centavos
  grupo_id uuid,                                -- um pagamento distribuído entre várias vendas
  anulado_em timestamptz, anulado_por uuid references public.perfis(id), motivo_anulacao text,
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now()
);
create index recebimentos_venda on public.recebimentos (venda_id);
create index recebimentos_data on public.recebimentos (data);

create table public.devolucoes (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete restrict,
  data date not null,
  motivo text,
  venda_troca_id uuid unique references public.vendas(id), -- preenchido quando foi troca
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now()
);
create index devolucoes_venda on public.devolucoes (venda_id);
create table public.devolucao_itens (
  id uuid primary key default gen_random_uuid(),
  devolucao_id uuid not null references public.devolucoes(id) on delete restrict,
  venda_item_id uuid not null references public.venda_itens(id) on delete restrict,
  quantidade int not null check (quantidade > 0),
  valor bigint not null check (valor >= 0),
  destino text not null check (destino in ('estoque', 'perda')),
  unique (devolucao_id, venda_item_id)
);
create index devolucao_itens_item on public.devolucao_itens (venda_item_id);

create table public.creditos_cliente (          -- livro-razão: saldo = soma
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  valor bigint not null check (valor <> 0),     -- positivo = ganhou crédito; negativo = usou
  recebimento_id uuid not null references public.recebimentos(id) on delete restrict,
  criado_em timestamptz not null default now()
);
create index creditos_cliente_cliente on public.creditos_cliente (cliente_id);

-- ============ 6. ESTOQUE ============
create table public.movimentos_estoque (        -- livro-razão: só inserção
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.produtos(id) on delete restrict,
  tipo text not null check (tipo in ('estoque_inicial', 'entrada', 'venda', 'cancelamento_venda',
                                     'devolucao', 'perda', 'ajuste')),
  quantidade int not null check (quantidade <> 0), -- com sinal
  custo_unitario bigint check (custo_unitario >= 0),
  venda_item_id uuid references public.venda_itens(id) on delete restrict,
  devolucao_item_id uuid references public.devolucao_itens(id) on delete restrict,
  importacao_id uuid references public.importacoes(id),
  motivo text,
  data date not null default privado.hoje(),
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now(),
  check ((tipo in ('venda', 'cancelamento_venda')) = (venda_item_id is not null)),
  check (tipo not in ('venda', 'perda') or quantidade < 0),
  check (tipo not in ('estoque_inicial', 'entrada', 'cancelamento_venda', 'devolucao') or quantidade > 0)
);
-- Garantia física de que a mesma venda não baixa (nem devolve) estoque duas vezes:
create unique index mov_venda_uma_vez on public.movimentos_estoque (venda_item_id, tipo) where venda_item_id is not null;
create unique index mov_devolucao_uma_vez on public.movimentos_estoque (devolucao_item_id, tipo) where devolucao_item_id is not null;
create index mov_produto on public.movimentos_estoque (produto_id, criado_em desc);

create function privado.aplicar_movimento() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.produtos set quantidade = quantidade + new.quantidade, atualizado_em = now()
   where id = new.produto_id;                   -- o CHECK (quantidade >= 0) barra saldo negativo
  return new;
end $$;
create trigger aplicar_movimento after insert on public.movimentos_estoque
  for each row execute function privado.aplicar_movimento();

-- Só excluir_produto, desfazer_importacao e juntar_clientes ligam a permissão, e só na própria transação:
--   perform set_config('privado.manutencao', 'sim', true);
create function privado.bloquear_alteracao() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('privado.manutencao', true), '') <> 'sim' then
    raise exception 'REGISTRO_IMUTAVEL' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger movimentos_imutaveis before update or delete on public.movimentos_estoque
  for each row execute function privado.bloquear_alteracao();
create trigger creditos_imutaveis before update or delete on public.creditos_cliente
  for each row execute function privado.bloquear_alteracao();

-- ============ 7. OUTRAS RECEITAS E DESPESAS ============
create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('despesa', 'receita')),
  categoria text not null check (categoria in ('mercadoria', 'embalagem', 'transporte', 'aluguel', 'contas',
                                               'divulgacao', 'conserto', 'impostos', 'outros')),
  descricao text not null check (length(trim(descricao)) between 2 and 120),
  valor bigint not null check (valor > 0),
  vencimento date not null,
  pago_em date,                                 -- NULL = ainda não paga / não recebida
  fornecedor_id uuid references public.fornecedores(id) on delete restrict,
  observacoes text,
  excluido_em timestamptz,
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now()
);
create index lancamentos_vencimento on public.lancamentos (vencimento) where excluido_em is null;

-- ============ 8. APOIO: IDEMPOTÊNCIA, AUDITORIA, BACKUP, TUTORIAIS ============
create table privado.operacoes (                -- evita gravar duas vezes o mesmo toque
  chave uuid primary key,
  operacao text not null,
  resumo_entrada text not null,                 -- md5 do payload
  resultado jsonb,
  criado_em timestamptz not null default now()
);

create table public.auditoria (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  perfil_id uuid references public.perfis(id),
  acao text not null,                           -- ex.: 'venda.cancelada'
  entidade text not null, entidade_id uuid,
  antes jsonb, depois jsonb
);
create index auditoria_entidade on public.auditoria (entidade, entidade_id, quando desc);

create table public.backup_execucoes (
  id uuid primary key default gen_random_uuid(),
  iniciado_em timestamptz not null, concluido_em timestamptz,
  motivo text not null check (motivo in ('automatico', 'manual', 'antes_de_atualizacao')),
  status text not null check (status in ('em_andamento', 'verificado', 'falhou')),
  arquivo text, tamanho_bytes bigint, sha256 text,
  imagens_total int, contagens jsonb, erro text
);

create table public.tutoriais_progresso (
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  tutorial text not null, versao int not null,
  passo int not null default 0,
  status text not null check (status in ('em_andamento', 'concluido', 'dispensado')),
  atualizado_em timestamptz not null default now(),
  primary key (perfil_id, tutorial)
);

-- ============ 9. VISÕES QUE CONTÊM AS REGRAS DE SALDO ============
create view public.vendas_resumo with (security_invoker = true) as
select v.*,
  d.devolvido,
  e.efetivo,
  r.pago,
  e.efetivo - r.pago as saldo
from public.vendas v
cross join lateral (
  select coalesce(sum(di.valor), 0)::bigint as devolvido
  from public.devolucoes dv join public.devolucao_itens di on di.devolucao_id = dv.id
  where dv.venda_id = v.id) d
cross join lateral (
  select case when v.status = 'cancelada' then 0 else v.total - d.devolvido end as efetivo) e
cross join lateral (
  select coalesce(sum(case natureza when 'recebimento' then valor else -valor end), 0)::bigint as pago
  from public.recebimentos where venda_id = v.id and anulado_em is null) r;

-- Pagamentos quitam sempre a parcela mais antiga; devoluções abatem das últimas.
create view public.parcelas_situacao with (security_invoker = true) as
select p.id, p.venda_id, v.cliente_id, p.numero, p.vencimento, p.valor,
  greatest(0, least(p.ate, v.efetivo) - greatest(p.ate - p.valor, v.pago))::bigint as pendente
from (select *, (sum(valor) over (partition by venda_id order by vencimento, numero))::bigint as ate
      from public.parcelas) p
join public.vendas_resumo v on v.id = p.venda_id;

-- ============ 10. CONFERÊNCIA AO FINAL DE CADA TRANSAÇÃO ============
create function privado.conferir_venda() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; alvo uuid; soma_itens bigint; soma_parcelas bigint;
begin
  if tg_table_name = 'vendas' then alvo := new.id; else alvo := new.venda_id; end if;
  select * into r from public.vendas_resumo where id = alvo;
  select coalesce(sum(total), 0) into soma_itens from public.venda_itens where venda_id = alvo;
  select coalesce(sum(valor), 0) into soma_parcelas from public.parcelas where venda_id = alvo;
  if r.tipo = 'venda' and soma_itens <> r.total then raise exception 'VENDA_ITENS_DIVERGENTES'; end if;
  if soma_parcelas <> r.total then raise exception 'VENDA_PARCELAS_DIVERGENTES'; end if;
  if r.pago < 0 or r.pago > r.efetivo then raise exception 'VENDA_PAGO_FORA_DO_LIMITE'; end if;
  if r.saldo > 0 and r.cliente_id is null then raise exception 'VENDA_PENDENTE_SEM_CLIENTE'; end if;
  return null;
end $$;
create constraint trigger conferir_venda after insert or update on public.vendas
  deferrable initially deferred for each row execute function privado.conferir_venda();
create constraint trigger conferir_venda after insert or update on public.parcelas
  deferrable initially deferred for each row execute function privado.conferir_venda();
create constraint trigger conferir_venda after insert or update on public.venda_itens
  deferrable initially deferred for each row execute function privado.conferir_venda();
create constraint trigger conferir_venda after insert or update on public.recebimentos
  deferrable initially deferred for each row execute function privado.conferir_venda();
create constraint trigger conferir_venda after insert or update on public.devolucoes
  deferrable initially deferred for each row execute function privado.conferir_venda();

-- Conferência geral. Resultado esperado: zero linhas. Usada nos testes, no backup e na tela Diagnóstico.
create function public.verificar_integridade()
returns table (regra text, registro uuid, detalhe text)
language sql stable security definer set search_path = '' as $$
  select 'estoque_difere_dos_movimentos', p.id, p.quantidade || ' x ' || coalesce(sum(m.quantidade), 0)
    from public.produtos p left join public.movimentos_estoque m on m.produto_id = p.id
   group by p.id having p.quantidade <> coalesce(sum(m.quantidade), 0)
  union all
  select 'baixa_de_estoque_da_venda', i.id, v.status || ': ' || coalesce(sum(m.quantidade), 0)
    from public.venda_itens i join public.vendas v on v.id = i.venda_id
    left join public.movimentos_estoque m on m.venda_item_id = i.id
   where i.produto_id is not null
   group by i.id, i.quantidade, v.status
  having coalesce(sum(m.quantidade), 0) <> case v.status when 'concluida' then -i.quantidade else 0 end
  union all
  select 'total_difere_dos_itens', v.id, v.total::text
    from public.vendas v left join public.venda_itens i on i.venda_id = v.id
   where v.tipo = 'venda' group by v.id having v.total <> coalesce(sum(i.total), 0)
  union all
  select 'total_difere_das_parcelas', v.id, v.total::text
    from public.vendas v left join public.parcelas p on p.venda_id = v.id
   group by v.id having v.total <> coalesce(sum(p.valor), 0)
  union all
  select 'pago_fora_do_limite', id, pago || ' de ' || efetivo
    from public.vendas_resumo where pago < 0 or pago > efetivo
  union all
  select 'saldo_difere_das_parcelas', v.id, v.saldo::text
    from public.vendas_resumo v join public.parcelas_situacao p on p.venda_id = v.id
   group by v.id, v.saldo having v.saldo <> sum(p.pendente)
  union all
  select 'devolveu_mais_que_comprou', i.id, sum(d.quantidade)::text
    from public.venda_itens i join public.devolucao_itens d on d.venda_item_id = i.id
   group by i.id, i.quantidade, i.total
  having sum(d.quantidade) > i.quantidade or sum(d.valor) > i.total
  union all
  select 'credito_negativo', cliente_id, sum(valor)::text
    from public.creditos_cliente group by cliente_id having sum(valor) < 0
$$;

-- ============ 11. ACESSO ============
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy leitura on public.%I for select to authenticated using ((select privado.perfil_atual()) is not null)', t);
  end loop;
end $$;
revoke all on all functions in schema public from public, anon;
grant usage on schema privado to authenticated;  -- necessário para a política chamar perfil_atual()
revoke all on all functions in schema privado from public, anon;
grant execute on function privado.perfil_atual() to authenticated;
grant select on public.vendas_resumo, public.parcelas_situacao to authenticated;
-- Não há INSERT, UPDATE ou DELETE direto para o navegador: toda escrita passa pelas funções da seção 11.4.

-- ============ DADOS INICIAIS (11.3) ============
insert into public.categorias (nome, ordem) values ('Joias', 1), ('Óculos de sol', 2), ('Outros', 3);
insert into public.categorias (nome, categoria_pai_id, ordem)
select n, (select id from public.categorias where nome = 'Joias'), o
from (values ('Anéis',1),('Brincos',2),('Colares',3),('Pulseiras',4),('Conjuntos',5),('Outras joias',6)) x(n,o);
insert into public.formas_pagamento (nome, tipo, ordem) values
 ('PIX','pix',1),('Dinheiro','dinheiro',2),('Cartão de crédito','credito',3),('Cartão de débito','debito',4),
 ('Crédito da cliente','credito_cliente',9);
insert into public.configuracoes default values;
