# Cópia de segurança: preparação (uma vez)

Especificação: MASTER_SPECIFICATION 14.6 a 14.9. Quem faz é o responsável. Nenhum segredo entra no código, em mensagens ou em conversas.

## 1. Chave de criptografia (age)
1. No seu computador, instale o `age` e rode `age-keygen -o chave-privada.age.txt`.
2. A linha `# public key: age1...` é a chave pública. Salve só ela em `scripts/backup/chave-publica.age.txt` e faça commit desse arquivo. A chave pública pode ficar no repositório.
3. A chave privada **nunca** vai para o repositório nem para a nuvem. Guarde em dois lugares offline (pendrive + papel ou gerenciador de senhas).

## 2. Bucket no Cloudflare R2
1. Crie o bucket (ex.: `marilda-backup`).
2. Regra de bloqueio (Bucket lock) de 30 dias no prefixo `banco/`.
3. Ciclo de vida: `banco/ciclo/` 45 dias, `banco/atualizacao/` 45 dias, `banco/mensal/` 12 meses, `manifestos/` 24 meses. `imagens/` sem expiração.
4. Crie um token de API do R2 com permissão **Object Read & Write** só nesse bucket. Ele não deve poder apagar o bucket.

## 3. Senha do leitor do banco
No SQL Editor do Supabase (troque a senha por uma forte, gerada por você):
```sql
alter role backup_leitor login password 'SENHA_FORTE';
```
A URL fica `postgresql://backup_leitor.<ref-do-projeto>:SENHA_FORTE@<host-do-pooler>:5432/postgres` (use a porta 5432, modo sessão).

## 4. Segredos e variável no GitHub
Em Settings → Secrets and variables → Actions:

| Segredo | Valor |
|---|---|
| BACKUP_BANCO_URL | a URL do passo 3 |
| R2_ENDPOINT | `https://<conta>.r2.cloudflarestorage.com` |
| R2_BUCKET | nome do bucket |
| R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY | token do passo 2.4 |
| FOTOS_S3_ENDPOINT | Supabase → Storage → S3 Connection → Endpoint |
| FOTOS_ACCESS_KEY_ID / FOTOS_SECRET_ACCESS_KEY | chave S3 do Storage (somente leitura, se possível) |
| HEALTHCHECKS_URL | URL de ping de uma verificação no healthchecks.io (período 1 dia, tolerância 1 dia, aviso por e-mail ao suporte) |

Variável (aba Variables): `INTERVALO_BACKUP_DIAS` = `3`.

O workflow `backup.yml` precisa estar no branch `main`: o Worker dispara a execução em `main`.

## 5. Segredos do Worker (Cloudflare)
```bash
npx wrangler secret put GITHUB_TOKEN
```
Token fine-grained do GitHub, só neste repositório, permissão **Actions: Read and write**, validade de 1 ano (anote a data para renovar).
```bash
npx wrangler secret put SUPABASE_URL
```
```bash
npx wrangler secret put SUPABASE_CHAVE_PUBLICA
```
(a chave anon/publishable, a mesma do app).

## 6. Conferir
1. Em Actions → Cópia de segurança → Run workflow, motivo `manual`.
2. Abra o app: Ajustes → Cópia de segurança deve mostrar "Seus dados estão protegidos".
3. Faça o primeiro ensaio de restauração (`restauracao.md`) e registre em `ensaios.md`.
