# Lume · prévia conectada para Windows

Esta pasta executa a prévia web local. O app Expo da pasta superior permanece independente e ainda usa o diário local.

Com Node 24 instalado, execute `node servidor.cjs` aqui e acesse http://127.0.0.1:18436. Em Windows, Abrir Lume.cmd inicia o servidor e abre o navegador. O pacote de teste separado já inclui o executável Node para Windows x64. Feche a janela do terminal ao terminar.

## Teste com conta própria

1. Selecione Criar conta. Informe usuário, e-mail acessível e senha exclusiva de teste. O cadastro usa o servidor real do Biblio-Talk. A entrega do e-mail depende do SMTP do servidor.
2. Abra o link recebido ou cole o link em Confirmar e-mail. Se já tiver confirmado no site, volte ao login. Reenvio disponível.
3. Após entrar, abra Global ou Seguindo. Curtir, descurtir e comentar afetam o servidor. As rotas de logs usam commentText e as de notas usam content e hasSpoiler. O feed não informa todas as curtidas do usuário. O coração usa o último estado confirmado neste navegador. Resenhas independentes (source review) não têm rotas sociais nesta API.
4. Em Busca, use Salvar na estante para sincronizar o status. Na Biblioteca, alterne entre Quero ler, Lendo, Lido e Abandonado. Alterar status permite mover ou remover. A visibilidade da estante depende da API. Dados legados, progresso por página, preferências e textos da aba Resenha continuam locais.
5. Sair encerra a sessão local e solicita logout. O token fica em memória. Atualizar a página exige novo login.

## Desenvolvimento

A interface usa React Native Web. Para recompilar Lume.html, use `npm ci` e `npm run build` nesta pasta. O servidor local aceita somente rotas explícitas em 127.0.0.1 e encaminha chamadas à origem HTTPS da configuração web da develop. Nunca inclua credenciais no código.

O teste de integração com respostas simuladas requer Python, Playwright e Chromium. Execute `python smoke.py` com o servidor ativo. O teste intercepta as chamadas da API antes de preencher os campos. Não utiliza uma conta real.
