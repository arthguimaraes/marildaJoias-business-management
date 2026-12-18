-- Conferência da cópia restaurada (14.4, passo 6). Roda no banco de teste, nunca na produção.
-- 1) A integridade não pode devolver linhas; 2) imprime as contagens em JSON para comparar.mjs.
\set ON_ERROR_STOP on
do $$
declare n int;
begin
  select count(*) into n from public.verificar_integridade();
  if n > 0 then raise exception 'INTEGRIDADE_COM_PROBLEMAS: % linha(s)', n; end if;
end $$;
\pset tuples_only on
\pset format unaligned
select privado.contagens_backup();
