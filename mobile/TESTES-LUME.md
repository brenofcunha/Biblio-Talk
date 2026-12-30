# Lume para testes em celular

Use a branch `feat/lume-mobile` e abra a pasta `mobile` no VS Code. O ponto de entrada é index.ts e o componente é LumeMobile.tsx. O App.tsx original continua disponível para consulta. A pasta windows contém a prévia anterior.

## Executar

Com Node 24 e npm, rode dentro de mobile

```sh
npm ci
npm run check
npm test
npm start
```

O postinstall monta generated.cjs usando bundle.cjs. Não versione o arquivo gerado. Rode npm start novamente após editar o conteúdo da interface. Use Expo Go compatível com o SDK 58 ou um dispositivo com build de desenvolvimento. Para verificar a exportação local use `npx expo export --platform all`.

## Distribuir

Revise o identificador provisório br.com.lume.leitura no app.json, os certificados, a conta Expo da equipe e o servidor de testes antes de compartilhar. O padrão usa a API real do projeto e as ações alteram dados reais. Para outro servidor defina EXPO_PUBLIC_API_URL com a origem HTTPS sem /api/v1 no ambiente de build. Não inclua segredos no aplicativo.

```sh
npx eas-cli login
npx eas-cli init
npx eas-cli build --platform android --profile preview
```

Depois de configurar a assinatura e concluir a compilação, instale o APK em um Android e valide a lista abaixo. Compartilhe o link interno fornecido pelo Expo apenas com os testadores. No iPhone, com a conta Apple Developer da equipe, use `npx eas-cli device:create` para registrar os dispositivos antes de `npx eas-cli build --platform ios --profile preview`. Para TestFlight, configure o app no App Store Connect e use o perfil production com a assinatura da equipe.

## Verificação manual

- Entre como visitante, confira Voltar, os quatro painéis da biblioteca e o filtro de status. Feche e reabra para validar o SQLite.
- Digite senhor em Busca, espere as sugestões, abra Senhor das Moscas e volte. Confirme que uma consulta anterior não substitui o texto novo.
- Use duas contas de teste. Crie, confirme o e-mail e entre. Confira seguir e deixar de seguir pelo feed, seguidores e seguindo no perfil, comentários e curtidas. Verifique alterações na estante da conta.
- Escolha uma foto e uma capa em Editar perfil. Salve, saia e entre de novo. Confira a privacidade e os dados da conta.
- Verifique teclado, modo escuro, retorno do Android e áreas seguras do iPhone.

## Arquitetura e limites

App híbrido Expo com interface empacotada em uma WebView local. Não carrega o site do ChatGPT. bridge.js envia requisições ao componente nativo, que chama a API HTTPS. Token em memória. Não há login persistente. O diário, as metas, resenhas locais e as anotações ficam no SQLite, separados por conta. A estante do servidor suporta só quatro estados. Pausado e Relendo são locais. Visitantes mantêm fotos locais.

A busca consulta a API do projeto e complementa títulos com Open Library e, se necessário, Google Books. Consultas de três caracteres ou mais podem ser enviadas a esses catálogos sem dados da conta. Resultados exclusivamente externos são locais até existir um ID no backend. O Google Books pode impor limites. Para a versão pública, centralizar a busca complementar e a importação no servidor, revisar privacidade e limitar requisições de perfis no feed.
