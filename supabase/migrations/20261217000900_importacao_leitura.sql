-- Leitura das linhas em revisão, com o cadastro já existente ao lado (16.3, etapa Repetidos).
create function public.linhas_importacao(p_importacao uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_perfil uuid := privado.exigir_perfil(); v_tipo text;
begin
  select tipo into v_tipo from public.importacoes where id = p_importacao;
  if v_tipo is null then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'numero', l.numero, 'original', l.original, 'dados', l.dados, 'problemas', l.problemas,
      'decisao', l.decisao, 'repetido', l.repetido, 'repetido_linha', l.repetido_linha,
      'existente', case
        when l.registro_existente_id is null then null
        when v_tipo = 'produtos' then (select jsonb_build_object('id', p.id, 'nome', p.nome, 'codigo', p.codigo,
            'categoria', c.nome, 'preco_venda', p.preco_venda, 'quantidade', p.quantidade, 'tamanho', p.tamanho)
          from public.produtos p join public.categorias c on c.id = p.categoria_id where p.id = l.registro_existente_id)
        else (select jsonb_build_object('id', c.id, 'nome', c.nome, 'telefone', c.telefone, 'whatsapp', c.whatsapp,
            'email', c.email) from public.clientes c where c.id = l.registro_existente_id)
      end) order by l.numero)
    from public.importacao_linhas l where l.importacao_id = p_importacao), '[]'::jsonb);
end $$;

revoke all on function public.linhas_importacao(uuid) from public, anon;
grant execute on function public.linhas_importacao(uuid) to authenticated;
