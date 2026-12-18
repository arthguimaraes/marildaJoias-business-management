#!/usr/bin/env bash
# Cópia de segurança conferida (MASTER_SPECIFICATION 14.4). Roda no GitHub Actions (backup.yml).
# Variáveis (segredos do GitHub, nunca no código): BANCO_URL (pooler de sessão, usuário backup_leitor),
# TESTE_URL (PostgreSQL vazio do serviço do workflow), R2_ENDPOINT, R2_BUCKET, AWS_ACCESS_KEY_ID,
# AWS_SECRET_ACCESS_KEY (credencial R2 sem permissão de apagar), FOTOS_S3_ENDPOINT, FOTOS_ACCESS_KEY_ID,
# FOTOS_SECRET_ACCESS_KEY, FOTOS_BUCKET, MONITOR_URL, MOTIVO, INTERVALO_BACKUP_DIAS, VERSAO.
set -Eeuo pipefail
cd "$(dirname "$0")"
TMP="$(mktemp -d)"
ID=""
PSQL=(psql -X -v ON_ERROR_STOP=1 -q -t -A)

registrar_falha() {
  local motivo="${1:-ERRO_DESCONHECIDO}"
  if [[ -n "$ID" ]]; then
    "${PSQL[@]}" "$BANCO_URL" -v id="$ID" -v erro="$motivo" \
      <<< "update public.backup_execucoes set status='falhou', concluido_em=now(), erro=left(:'erro', 500) where id=:'id'" || true
  fi
  [[ -n "${MONITOR_URL:-}" ]] && curl -fsS -m 10 "$MONITOR_URL/fail" >/dev/null || true
}
limpar() { rm -rf "$TMP"; }
trap 'registrar_falha "FALHOU_NA_LINHA_${LINENO}: ${ETAPA:-}"' ERR
trap limpar EXIT

MOTIVO="${MOTIVO:-automatico}"
INTERVALO="${INTERVALO_BACKUP_DIAS:-3}"

[[ -s chave-publica.age.txt ]] || { echo "Falta scripts/backup/chave-publica.age.txt (14.6)." >&2; exit 1; }

ETAPA="decidir"
precisa="$("${PSQL[@]}" "$BANCO_URL" -c "select privado.backup_necessario(${INTERVALO}, '${MOTIVO//\'/}')")"
if [[ "$precisa" != "t" ]]; then
  echo "Cópia conferida há menos de ${INTERVALO} dias. Nada a fazer."
  [[ -n "${MONITOR_URL:-}" ]] && curl -fsS -m 10 "$MONITOR_URL" >/dev/null || true
  exit 0
fi

ETAPA="1 registrar em_andamento"
ID="$("${PSQL[@]}" "$BANCO_URL" -v motivo="$MOTIVO" \
  <<< "insert into public.backup_execucoes (iniciado_em, motivo, status) values (now(), :'motivo', 'em_andamento') returning id" | head -1)"

ETAPA="2 contar na origem"
"${PSQL[@]}" "$BANCO_URL" -c "select privado.contagens_backup()" > "$TMP/origem.json"
"${PSQL[@]}" "$BANCO_URL" -c "select coalesce(contagens, 'null') from public.backup_execucoes where status='verificado' order by concluido_em desc limit 1" > "$TMP/anterior.json"
[[ -s "$TMP/anterior.json" ]] || echo null > "$TMP/anterior.json"

ETAPA="3 pg_dump"
DATA="$(TZ=America/Sao_Paulo date +%Y-%m-%d_%H%M)"
DUMP="$TMP/banco_${DATA}.dump"
pg_dump -Fc --no-owner -n public -n privado -f "$DUMP" "$BANCO_URL"
[[ -s "$DUMP" ]] || { registrar_falha "DUMP_VAZIO"; trap - ERR; exit 1; }

ETAPA="4 fotos"
IMAGENS=0
if [[ -n "${FOTOS_BUCKET:-}" ]]; then
  echo "Lendo fotos do Supabase (bucket $FOTOS_BUCKET)"
  AWS_ACCESS_KEY_ID="$FOTOS_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$FOTOS_SECRET_ACCESS_KEY" AWS_DEFAULT_REGION=auto \
    aws s3 sync "s3://$FOTOS_BUCKET" "$TMP/imagens" --endpoint-url "$FOTOS_S3_ENDPOINT" --only-show-errors
  # Só acrescenta: sem --delete, foto apagada no sistema continua na cópia.
  echo "Gravando fotos no R2"
  aws s3 sync "$TMP/imagens" "s3://$R2_BUCKET/imagens" --endpoint-url "$R2_ENDPOINT" --only-show-errors
  IMAGENS="$(find "$TMP/imagens" -type f | wc -l)"
fi

ETAPA="5 restaurar em banco limpo"
psql -X -v ON_ERROR_STOP=1 -q "$TESTE_URL" -f preparar-banco-teste.sql
pg_restore --no-owner --exit-on-error -d "$TESTE_URL" "$DUMP"

ETAPA="6 conferir"
psql -X -v ON_ERROR_STOP=1 -q "$TESTE_URL" -f conferir.sql | tail -1 > "$TMP/restaurado.json"
node comparar.mjs "$TMP/origem.json" "$TMP/restaurado.json" "$TMP/anterior.json"

ETAPA="7 criptografar"
age -R chave-publica.age.txt -o "$DUMP.age" "$DUMP"
rm -f "$DUMP"
SHA="$(sha256sum "$DUMP.age" | cut -d' ' -f1)"
TAMANHO="$(stat -c %s "$DUMP.age")"

ETAPA="8 enviar e conferir hash"
case "$MOTIVO" in
  antes_de_atualizacao) PREFIXO="banco/atualizacao" ;;
  *) if [[ "$(TZ=America/Sao_Paulo date +%d)" -le "$INTERVALO" ]]; then PREFIXO="banco/mensal"; else PREFIXO="banco/ciclo"; fi ;;
esac
ARQ="$PREFIXO/$(basename "$DUMP.age")"
aws s3 cp "$DUMP.age" "s3://$R2_BUCKET/$ARQ" --endpoint-url "$R2_ENDPOINT" --only-show-errors
aws s3 cp "s3://$R2_BUCKET/$ARQ" "$TMP/volta.age" --endpoint-url "$R2_ENDPOINT" --only-show-errors
[[ "$(sha256sum "$TMP/volta.age" | cut -d' ' -f1)" == "$SHA" ]] || { registrar_falha "HASH_DIFERENTE_APOS_ENVIO"; trap - ERR; exit 1; }

ETAPA="9 manifesto"
"${PSQL[@]}" "$BANCO_URL" -c "select privado.ids_anonimizados()" > "$TMP/anon.json"
SAIDA="$TMP/manifesto.json" node -e '
  const fs = require("fs"); const [o, a, arq, sha, tam, img, versao, motivo] = process.argv.slice(1);
  fs.writeFileSync(process.env.SAIDA, JSON.stringify({
    data: new Date().toISOString(), versao, motivo, arquivo: arq, sha256: sha, tamanho_bytes: Number(tam),
    imagens_total: Number(img), contagens: JSON.parse(fs.readFileSync(o, "utf8")),
    ids_anonimizados: JSON.parse(fs.readFileSync(a, "utf8")),
  }, null, 2));' "$TMP/origem.json" "$TMP/anon.json" "$ARQ" "$SHA" "$TAMANHO" "$IMAGENS" "${VERSAO:-desconhecida}" "$MOTIVO"
aws s3 cp "$TMP/manifesto.json" "s3://$R2_BUCKET/manifestos/$(basename "$DUMP").json" --endpoint-url "$R2_ENDPOINT" --only-show-errors

ETAPA="10 registrar verificado"
"${PSQL[@]}" "$BANCO_URL" -v id="$ID" -v arq="$ARQ" -v sha="$SHA" -v tam="$TAMANHO" -v img="$IMAGENS" \
  -v cont="$(cat "$TMP/origem.json")" \
  <<< "update public.backup_execucoes set status='verificado', concluido_em=now(), arquivo=:'arq', sha256=:'sha',
      tamanho_bytes=:'tam', imagens_total=:'img', contagens=:'cont'::jsonb where id=:'id'"
[[ -n "${MONITOR_URL:-}" ]] && curl -fsS -m 10 "$MONITOR_URL" >/dev/null || true
echo "Cópia conferida: $ARQ"
