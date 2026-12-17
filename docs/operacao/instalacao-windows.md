# Instalar o aplicativo no Windows

Quem faz: o suporte, nunca a dona sozinha (17.4).

Requisitos: Windows 10 22H2 ou 11, 64 bits, com internet.

1. No GitHub, abra **Releases** e escolha a versão `desktop-vX.Y.Z` mais recente, ou baixe o
   artefato do fluxo *Aplicativo Windows*.
2. Baixe o instalador (`Loja_X.Y.Z_x64-setup.exe`) e o arquivo `.sha256` ao lado dele.
3. **Confira o SHA-256 antes de instalar.** No PowerShell:
   ```powershell
   Get-FileHash .\Loja_0.1.0_x64-setup.exe -Algorithm SHA256
   ```
   O valor tem de ser **idêntico** ao do arquivo `.sha256`. Se for diferente, não instale.
4. Execute o instalador com a conta comum da dona. Ele **não pede senha de administrador**.
5. O Windows pode mostrar o aviso do SmartScreen, porque o programa não tem certificado pago.
   Como o SHA-256 conferiu, escolha **Mais informações → Executar assim mesmo**.
   **Não oriente a dona a ignorar avisos de segurança** e não desligue o SmartScreen.
6. Confira: atalho na área de trabalho e no menu Iniciar; o aplicativo abre maximizado na tela de
   Entrar.
7. Entre com a conta da dona uma vez. O login do aplicativo é separado do login do navegador.

Duas variantes existem e não se misturam: **"Loja (teste)"** usa dados inventados, **"Loja"** usa
dados reais. No notebook da dona, instale só **"Loja"**, quando o piloto começar.

Desinstalar: Configurações do Windows → Aplicativos → "Loja" → Desinstalar.
