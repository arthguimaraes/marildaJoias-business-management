-- Fase 5 · "Baixar meus dados" (RF-59, 7.10): uma leitura com clientes, produtos, vendas e valores a receber.
-- Só leitura; dinheiro em centavos. Clientes anonimizados saem sem dados pessoais (já apagados na tabela).

create function public.exportar_tudo()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil();
  return jsonb_build_object(
    'clientes', coalesce((select jsonb_agg(jsonb_build_object(
        'nome', c.nome, 'telefone', c.telefone, 'whatsapp', c.whatsapp, 'email', c.email,
        'aniversario', case when c.aniversario_dia is null then null
                            else lpad(c.aniversario_dia::text, 2, '0') || '/' || lpad(c.aniversario_mes::text, 2, '0') end,
        'endereco', c.endereco, 'observacoes', c.observacoes, 'ativo', c.ativo,
        'saldo', privado.saldo_cliente(c.id)) order by c.nome)
      from public.clientes c), '[]'::jsonb),
    'produtos', coalesce((select jsonb_agg(jsonb_build_object(
        'codigo', p.codigo, 'nome', p.nome, 'categoria', cat.nome, 'preco_venda', p.preco_venda,
        'preco_custo', p.preco_custo, 'quantidade', p.quantidade, 'tamanho', p.tamanho,
        'material', p.material, 'fornecedor', f.nome, 'ativo', p.ativo) order by p.nome)
      from public.produtos p
      join public.categorias cat on cat.id = p.categoria_id
      left join public.fornecedores f on f.id = p.fornecedor_id), '[]'::jsonb),
    'vendas', coalesce((select jsonb_agg(jsonb_build_object(
        'numero', v.numero, 'data', v.data_venda, 'tipo', v.tipo, 'cliente', c.nome,
        'total', v.total, 'status', v.status, 'observacoes', v.observacoes) order by v.numero)
      from public.vendas v left join public.clientes c on c.id = v.cliente_id), '[]'::jsonb),
    'a_receber', coalesce((select jsonb_agg(jsonb_build_object(
        'cliente', x.nome, 'telefone', coalesce(x.whatsapp, x.telefone), 'saldo', x.saldo) order by x.nome)
      from (select c.nome, c.whatsapp, c.telefone, privado.saldo_cliente(c.id) saldo from public.clientes c) x
      where x.saldo > 0), '[]'::jsonb)
  );
end $$;

revoke all on function public.exportar_tudo() from public, anon;
grant execute on function public.exportar_tudo() to authenticated;
