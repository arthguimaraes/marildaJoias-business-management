#!/usr/bin/env bash
# Restauração conferida (MASTER_SPECIFICATION 14.8, passos 3 a 6). Uso pelo suporte, nunca automático.
# Uso: DESTINO_URL=... ./restaurar.sh <copia.dump.age> <manifesto.json> <chave-privada.txt> [manifesto-mais-recente.json]
# DESTINO_URL aponta para um projeto Supabase NOVO. O script recusa um banco que já tenha dados da loja.
set -Eeuo pipefail
cd "$(dirname "$0")"
[[ $# -ge 3 ]] || { echo "Uso: DESTINO_URL=... $0 <copia.dump.age> <manifesto.json> <chave-privada> [manifesto-recente.json]" >&2; exit 2; }
COPIA="$(realpath "$1")"; MANIFESTO="$(realpath "$2")"; CHAVE="$(realpath "$3")"
RECENTE="$(realpath "${4:-$2}")"
: "${DESTINO_URL:?Defina DESTINO_URL com o banco do projeto novo}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
PSQL=(psql -X -v ON_ERROR_STOP=1 -q -t -A)

echo "1/6 Conferindo SHA-256 com o manifesto"
esperado="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).sha256)' "$MANIFESTO")"
[[ "$(sha256sum "$COPIA" | cut -d' ' -f1)" == "$esperado" ]] || { echo "HASH_DIFERENTE: a cópia não confere com o manifesto." >&2; exit 1; }

echo "2/6 Conferindo que o destino é um banco novo"
if [[ "$("${PSQL[@]}" "$DESTINO_URL" -c "select to_regclass('public.produtos') is not null")" == "t" ]]; then
  echo "DESTINO_COM_DADOS: este banco já tem a loja. Crie um projeto novo (14.8 passo 4)." >&2; exit 1
fi

echo "3/6 Abrindo a cópia"
age -d -i "$CHAVE" -o "$TMP/banco.dump" "$COPIA"

echo "4/6 Preparando extensões e restaurando"
"${PSQL[@]}" "$DESTINO_URL" <<'SQL'
create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'backup_leitor') then
    create role backup_leitor nologin bypassrls;
  end if;
end $$;
SQL
# O projeto novo já tem o esquema public: pula só essa entrada, sem apagar nada no destino.
pg_restore -l "$TMP/banco.dump" | grep -v ' SCHEMA - public ' > "$TMP/lista"
pg_restore --no-owner --exit-on-error -L "$TMP/lista" -d "$DESTINO_URL" "$TMP/banco.dump"

echo "5/6 Conferindo integridade e contagens contra o manifesto"
psql -X -v ON_ERROR_STOP=1 -q "$DESTINO_URL" -f conferir.sql | tail -1 > "$TMP/restaurado.json"
node -e 'const fs=require("fs");fs.writeFileSync(process.argv[2],JSON.stringify(JSON.parse(fs.readFileSync(process.argv[1],"utf8")).contagens))' \
  "$MANIFESTO" "$TMP/origem.json"
node comparar.mjs "$TMP/origem.json" "$TMP/restaurado.json"

echo "6/6 Reaplicando anonimizações do manifesto mais recente"
ids="$(node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).ids_anonimizados||[]))' "$RECENTE")"
psql -X -v ON_ERROR_STOP=1 -q -v ids="$ids" "$DESTINO_URL" -f reaplicar-anonimizacoes.sql

echo "Restauração conferida. Siga restauracao.md a partir do passo 7."
