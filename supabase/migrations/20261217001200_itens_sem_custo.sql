-- RF-50 / RN-22: lista de peças vendidas sem preço de custo, para a tela "Completar custos".
-- Somente leitura. O preenchimento continua em public.completar_custo (custo preenchido nunca muda).

create or replace function public.itens_sem_custo(p_de date, p_ate date)
returns table (
  id uuid,
  venda_id uuid,
  data_venda date,
  descricao text,
  quantidade int,
  total bigint
)
language sql stable security definer set search_path = ''
as $$
  select vi.id, vi.venda_id, v.data_venda, vi.descricao, vi.quantidade, vi.total
  from public.venda_itens vi
  join public.vendas v on v.id = vi.venda_id
  where vi.custo_unitario is null
    and v.tipo = 'venda'
    and v.status = 'concluida'
    and v.data_venda between p_de and p_ate
  order by v.data_venda desc, vi.descricao;
$$;

revoke all on function public.itens_sem_custo(date, date) from public, anon;
grant execute on function public.itens_sem_custo(date, date) to authenticated;
