# Restauração (MASTER_SPECIFICATION 14.8)

Só o suporte faz. Não existe botão de restaurar no app. O projeto antigo **não** é apagado nem alterado.

1. Avise a dona que o sistema ficará fora do ar e anote a hora de início.
2. Crie um projeto Supabase **novo** e aplique todas as migrations (`supabase db push` apontando para ele).
3. Baixe do R2 a cópia (`banco/...dump.age`) e o manifesto correspondente (`manifestos/...json`), e o manifesto mais recente.
4. Tenha a chave privada age em mãos (offline).
5. Rode:
   ```bash
   DESTINO_URL='postgresql://...projeto-novo...' scripts/backup/restaurar.sh copia.dump.age manifesto.json chave-privada.age.txt manifesto-mais-recente.json
   ```
   O script recusa um banco que já tenha dados da loja.
6. O script confere contagens e somas contra o manifesto e reaplica as anonimizações feitas depois da cópia. Qualquer diferença: pare e investigue.
7. Copie `imagens/` do R2 para o Storage do projeto novo (mesmos caminhos, bucket `produtos`), por exemplo com `rclone copy`.
8. Recrie as 2 contas (dona e suporte) em Authentication, atualize `perfis.auth_user_id` com os novos UIDs e faça os testes de acesso: dona entra e vê a loja; suporte entra; uma conta sem perfil é recusada.
9. Aponte o app para o projeto novo: troque `VITE_SUPABASE_URL` e a chave pública nos segredos do GitHub e do Worker, e publique de novo.
10. Confira com a dona as últimas vendas e recebimentos de que ela se lembra.
11. Mantenha o projeto antigo por 30 dias antes de qualquer decisão sobre ele.

Meta: menos de 4 horas do passo 1 ao 10.
