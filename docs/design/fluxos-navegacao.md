# Fluxos de navegação

## Primeiro uso

Entrar com conta existente leva ao Início. Para uma conta nova, peça nome e ofereça foto. Em seguida, apresente Aparência e Perfil de leitor. Só o perfil é obrigatório nessa parte da personalização.

| Etapa | Continuar | Pular |
|---|---|---|
| Aparência | Aplicar Automático, Claro ou Escuro | Manter Automático no primeiro acesso |
| Perfil de leitor | Iniciante, casual ou assíduo | Indisponível |
| Gêneros, quando disponível | Guardar seleção | Seguir sem preferências |
| Já lidos, casual ou assíduo | Registrar um ou mais livros sem exigir nota | Leitura atual |
| Leitura atual, casual ou assíduo | Registrar livro em andamento | Metas |
| Metas, todos | Salvar páginas por dia e/ou livros por ano | Manter sem meta |
| Encontrar amigos, quando disponível | Seguir perfis escolhidos | Início |

No protótipo atual, iniciante vai do perfil às metas. Gêneros e amigos são etapas opcionais previstas na especificação. Voltar deve recuperar as escolhas e respeitar as etapas omitidas. Atualizar o indicador de progresso conforme o percurso.

## Aparência

Guardar a preferência como auto, light ou dark. Em auto, resolver o tema com prefers-color-scheme e acompanhar alterações do sistema. Ao escolher um tema manual, atualizar a prévia imediatamente e ignorar alterações do aparelho. Em Configurações, permitir voltar a Automático. Persistir a preferência, inclusive auto, entre visitas.

## Navegação principal

- Início → resenha → obra → voltar à mesma posição no feed. Bloquear spoilers também nas prévias.
- Busca → obra → status. Quero ler alimenta a lista automática. Lendo e Pausado permitem anotações. Lido, Relendo e Abandonado permitem avaliação opcional.
- Resenha → obra elegível → nota em meios pontos de 0,5 a 5 → salvar nota privada ou publicar resenha pública. Explicar a audiência antes de publicar.
- Biblioteca → Estante, Listas, Diário ou Anotações → detalhe → voltar mantendo filtro e posição.
- Perfil → engrenagem → Configurações → aparência, privacidade ou hábitos. Exibir a engrenagem também nas demais telas principais, exceto durante a avaliação.

## Testes manuais

- [ ] Em Automático, mudar o sistema de claro para escuro. Fixar Claro, reiniciar e verificar se a escolha continua ativa.
- [ ] Pular cada etapa opcional isoladamente, voltar e conferir seleções. Testar iniciante sem meta.
- [ ] Abrir uma lista pública sem conta e autenticar ao salvar. Retornar à mesma lista.
- [ ] Publicar com perfil privado e verificar que a obra mostra a resenha sem liberar a estante.
- [ ] Em 320 e 390 px, testar meia estrela, teclado, curtir e desfazer. Em 1366 px, verificar a lateral esquerda.
