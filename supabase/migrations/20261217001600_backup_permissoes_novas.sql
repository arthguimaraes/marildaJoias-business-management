-- O backup (backup_leitor) só recebeu leitura dos objetos que existiam na
-- migração 20261217000700. Objetos criados depois (ex.: a sequência
-- privado.cliente_anonimizada_seq) ficaram sem permissão e o pg_dump falhou.
-- Aqui: concede o que falta e define privilégios padrão para objetos futuros.
grant usage on schema public, privado to backup_leitor;
grant select on all tables in schema public, privado to backup_leitor;
grant select on all sequences in schema public, privado to backup_leitor;

alter default privileges in schema public, privado
  grant select on tables to backup_leitor;
alter default privileges in schema public, privado
  grant select on sequences to backup_leitor;
