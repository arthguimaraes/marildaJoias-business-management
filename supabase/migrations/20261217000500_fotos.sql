-- Fase 1 · Fotos de produto (RF-09, 13.4).
-- Leitura pública por endereço com UUID, sem listagem; envio só com perfil ativo; nunca apagar nem sobrescrever
-- (nome nunca reutilizado, o backup copia sem apagar: 14.4). Só JPEG e WebP, já reduzidos no aparelho.
-- Só existe no Supabase: o banco de ensaio dos testes não tem o esquema storage.
do $$
begin
  if to_regnamespace('storage') is null then return; end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('produtos', 'produtos', true, 400 * 1024, array['image/webp', 'image/jpeg'])
  on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

  -- Bucket público serve os arquivos sem política de leitura; sem política de SELECT, ninguém lista.
  execute $p$
    create policy fotos_envio on storage.objects for insert to authenticated
    with check (bucket_id = 'produtos' and (select privado.perfil_atual()) is not null
                and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}(-mini)?\.(webp|jpg)$')
  $p$;
end $$;
