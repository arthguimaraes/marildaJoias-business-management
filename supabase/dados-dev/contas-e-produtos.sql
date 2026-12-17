-- Dados SÓ do banco de desenvolvimento (loja-dev). Nunca roda em produção.
-- Pode rodar várias vezes: não duplica nada.

-- Perfis das contas de teste (as contas em si foram criadas no painel do Supabase).
-- A conta da dona foi recriada com o e-mail certo: o perfil existente passa para a conta nova.
update public.perfis p set auth_user_id = v.id
from (values
  ('7efde3d1-1f81-4538-a2b8-946bb38bf174'::uuid)
) v(id)
where p.papel = 'dona' and p.auth_user_id is distinct from v.id;

insert into public.perfis (auth_user_id, nome, papel) values
  ('7efde3d1-1f81-4538-a2b8-946bb38bf174', 'Marilda', 'dona'),
  ('c8791f13-fd36-4023-8fc6-cbbfa59e38fa', 'Suporte', 'suporte')
on conflict (auth_user_id) do nothing;

update public.configuracoes set telefone_suporte = '48999330538';

-- Produtos de teste: o código começa com TESTE para ninguém confundir com peça de verdade.
with novos (codigo, nome, categoria, preco_venda, preco_custo, qtd, minimo, tamanho, material) as (values
  ('TESTE-01', 'Anel solitário zircônia',      'Anéis',          8990,  3200, 5, 2,    '16', 'Prata 925'),
  ('TESTE-02', 'Anel aparador liso',           'Anéis',          5990,  2100, 1, null, '18', 'Folheado a ouro'),
  ('TESTE-03', 'Brinco argola média',          'Brincos',        6990,  2500, 8, 3,    null, 'Folheado a ouro'),
  ('TESTE-04', 'Brinco ponto de luz',          'Brincos',        4990,  1500, 0, 2,    null, 'Prata 925'),
  ('TESTE-05', 'Colar choker veneziana',       'Colares',       12990,  4800, 4, 2,    '40 cm', 'Folheado a ouro'),
  ('TESTE-06', 'Colar com pingente coração',   'Colares',        9990,  null, 3, null, '45 cm', 'Prata 925'),
  ('TESTE-07', 'Pulseira riviera',             'Pulseiras',     15990,  6000, 2, 1,    '18 cm', 'Prata 925'),
  ('TESTE-08', 'Conjunto colar e brinco gota', 'Conjuntos',     19990,  7500, 1, null, null, 'Folheado a ouro'),
  ('TESTE-09', 'Óculos de sol aviador',        'Óculos de sol', 18990,  7000, 6, 2,    null, 'Metal'),
  ('TESTE-10', 'Óculos de sol gatinho',        'Óculos de sol', 15990,  5500, 2, 2,    null, 'Acetato'),
  ('TESTE-11', 'Estojo para joias',            'Outros',         3990,  1200, 10, 3,   null, null)
), inseridos as (
  insert into public.produtos (codigo, nome, categoria_id, preco_venda, preco_custo, estoque_minimo, tamanho, material)
  select n.codigo, n.nome, c.id, n.preco_venda, n.preco_custo, n.minimo, n.tamanho, n.material
  from novos n join public.categorias c on c.nome = n.categoria
  where not exists (select 1 from public.produtos p where p.codigo = n.codigo)
  returning id, codigo
)
insert into public.movimentos_estoque (produto_id, tipo, quantidade, custo_unitario, motivo, criado_por)
select i.id, 'estoque_inicial', n.qtd, n.preco_custo, 'Produto de teste',
       (select id from public.perfis where papel = 'suporte' order by criado_em limit 1)
from inseridos i join novos n on n.codigo = i.codigo
where n.qtd > 0;
