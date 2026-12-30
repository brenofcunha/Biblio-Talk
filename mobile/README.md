# Lume para iOS e Android

Primeira fatia em React Native, Expo e TypeScript. Funciona com dados locais e quatro livros de demonstração. A aba Início destaca a leitura atual. A camada social e a autenticação ainda não estão conectadas.

## Rodar a partir de mobile/

Use Node 24 e npm. Abra um emulador Android ou simulador iOS compatível com a versão do Expo do projeto ou um aparelho com cliente Expo compatível.

```sh
npm ci
npm run check
npm test
npm start
```

No servidor Expo, use o QR em um aparelho na mesma rede, ou pressione a para Android e i para iOS no macOS. Se o Expo Go instalado não suportar este SDK, utilize uma build de desenvolvimento compatível. Este pacote contém código-fonte, sem binários assinados.

## Verificar a experiência

1. Entre em Personalizar experiência. Escolha Automático e mude a aparência do sistema. Verifique também Claro e Escuro.
2. Iniciante avança direto às metas. Casual e Assíduo permitem selecionar livros já lidos e uma leitura atual. Volte para alterar seleções e teste Pular.
3. Registre uma página em Início. Ao alcançar o total, confira o livro na Biblioteca. Nesta prévia, trocar a leitura substitui a posição anterior após confirmação. Livros sem total conhecido ainda não têm conclusão manual.
4. Em Resenha, selecione um livro lido, escolha uma das dez notas e salve. Abra de novo para editar. A prévia mantém uma resenha por livro, sem publicação.
5. Altere aparência e metas na engrenagem. Feche e reabra o app. O estado fica no SQLite local, sem conta. Use dados de teste. Não há envio de metas, resenhas ou progresso.
6. Antes de distribuir, testar teclado, margens e retorno nos dispositivos reais. Conferir a barra inferior em 320 e 390 pontos.

## API e design

Por padrão, Busca filtra títulos locais. Para testar a consulta remota, copie .env.example para .env e defina EXPO_PUBLIC_API_URL com a origem HTTPS da API de testes acessível pelo telefone, sem /api/v1. Reinicie o Expo. Não coloque segredos nessa variável. Apenas a busca envia consultas, usando GET /api/v1/books/search?q=... e a resposta success/data conforme frontend/src/services/api.ts da develop consultada em ff66780. Sem URL não há dependência do servidor.

Referências do [protótipo](https://www.figma.com/design/OKEWwUtsjN5Opw8TtrPgSS/Lume?node-id=37-56) e [guia de design](https://github.com/brenofcunha/Biblio-Talk/pull/3). Os quadros de personalização, a fonte Fraunces, os tokens e a proposta de aparência orientam esta versão. A entrada local substitui o formulário de login até a integração de contas. As capas são ilustrações de exemplo.

## Próximas entregas

- Conferir visualmente os quadros atuais e validar em Android e iOS.
- Integrar conta e sessões com a API, separar dados por usuário e decidir como importar o conteúdo local.
- Sincronizar diário, releituras, status, metas e resenhas. Testar privacidade e spoilers antes do feed social.
- Configurar identidade oficial, assinatura, ambiente de beta e distribuição privada.
