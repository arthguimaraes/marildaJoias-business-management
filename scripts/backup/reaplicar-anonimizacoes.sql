-- Reaplica as anonimizações do manifesto mais recente (13.5 e 14.8 passo 6).
-- Uso: psql -v ids='["uuid", ...]' -f reaplicar-anonimizacoes.sql
begin;
create temp table anon_ids on commit drop as
  select (v #>> '{}')::uuid as id, n
    from jsonb_array_elements(:'ids'::jsonb) with ordinality as t(v, n);

update public.clientes c set
  nome = 'Cliente removida nº ' || a.n, telefone = null, whatsapp = null, email = null,
  aniversario_dia = null, aniversario_mes = null, aniversario_ano = null,
  endereco = null, observacoes = null, anonimizado_em = coalesce(c.anonimizado_em, now())
  from anon_ids a where c.id = a.id and c.anonimizado_em is null;

update public.vendas set observacoes = null
 where cliente_id in (select id from anon_ids) and observacoes is not null;

update public.auditoria set antes = null, depois = null
 where entidade = 'cliente' and entidade_id in (select id from anon_ids);

update public.importacao_linhas set original = '{}', dados = '{}'
 where registro_existente_id in (select id from anon_ids);

update privado.operacoes set resultado = null
 where resultado ->> 'id' in (select id::text from anon_ids);

select count(*) as reaplicadas from anon_ids;
commit;
