-- Conferência da estrutura depois de migrar (dev e produção). Só leitura.
select 'versao' as item, current_setting('server_version') as valor
union all select 'tabela_sem_rls', relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all select 'funcao_executavel_por_anon', n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privado') and has_function_privilege('anon', p.oid, 'execute')
union all select 'escrita_do_navegador', table_name || ':' || privilege_type from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('authenticated', 'anon') and privilege_type <> 'SELECT'
union all select 'integridade', regra from public.verificar_integridade();
