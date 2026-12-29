# Lume · Especificação de produto v2

**Versão para revisão de produto, design e engenharia · 17 de dezembro de 2026**
**Base técnica** — [branch develop no commit aa5653e](https://github.com/brenofcunha/Biblio-Talk/tree/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79)
**Escopo** — Grill Me, perguntas 01 a 28. A pergunta 29, sobre conquistas, ficou pausada.

## Resumo para a equipe

O Lume é um diário de leitura com recursos sociais opcionais. Uma pessoa deve conseguir registrar o que leu, acompanhar seu ritmo e revisitar suas impressões mesmo sem seguir ninguém. Quem quiser compartilhar pode publicar resenhas, conversar em anotações e descobrir livros por meio dos amigos.

As três mudanças que mais afetam a implementação são **separar o histórico pessoal do voto público**, **separar a privacidade do perfil da visibilidade das publicações** e **permitir consultas públicas antes do login**. Recomenda-se resolver essas regras antes de ampliar o feed ou migrar dados.

| Termo | Como interpretar |
|---|---|
| Decidido | Comportamento acordado durante a discussão. Pode ainda não estar implementado. |
| Proposto | Solução de design, engenharia ou ordem de entrega sugerida para revisão. |
| Em aberto | Decisão que a equipe ainda precisa tomar. |
| Pós-MVP | Funcionalidade adiada. |

Esta especificação registra a direção do produto. O diagnóstico da branch é uma leitura estática de arquivos selecionados. A equipe ainda precisa executar os testes e validar o comportamento em ambiente integrado. Os links apontam para a versão analisada.

## 1. Produto e limites da primeira entrega

**Decidido.** Incentivar o prazer da leitura, preservar a memória de cada experiência e permitir a descoberta de obras. A gamificação favorece evolução pessoal e cooperação. Ficam excluídos rankings, competição entre leitores e reações diretas a capítulos. A interface usa Lume. O repositório mantém o nome Biblio-Talk.

**Hipótese a validar.** Leitores próximos relataram dificuldades ao experimentar Skoob e Goodreads. Ainda falta identificar em que tarefa desistiram, por quê e se as funções propostas mudariam esse comportamento. Os relatos não estimam o tamanho do mercado.

### Recorte recomendado para o MVP

| Entrega | Conteúdo |
|---|---|
| Essencial para uso individual | Cadastro curto, acesso público, busca, seis status, progresso, diário, releituras, notas pessoais, avaliações e metas opcionais. |
| Essencial para o social | Perfis, solicitações, reciprocidade, resenhas, curtidas, comentários, listas públicas por link, proteção de spoilers e denúncias. |
| Incentivo inicial | Sequência própria opcional, registro retroativo, lembrete configurável e explicação da regra de recuperação escolhida. |
| Escopo a confirmar | Listas colaborativas, curtidas e salvamentos de listas, cards para Stories, sequências em dupla, protetores e personalização avançada do feed. |
| Pós-MVP | Chat privado, clubes com conversa em grupo e privacidade por livro. A equivalência automatizada entre edições por IA também é recomendada para uma etapa posterior. |

O sistema de conquistas ainda não foi definido. XP, moedas, níveis, insígnias e recompensas específicas permanecem fora dos critérios de aceite desta versão.

## 2. Acesso e primeiro uso

### Visitantes

É possível pesquisar livros, consultar médias e gráficos, ler resenhas públicas, explorar listas públicas e acessar a parte visível dos perfis sem cadastro. Curtir, comentar, seguir, salvar, registrar leituras ou publicar exige autenticação. Links externos devem abrir diretamente o conteúdo público correspondente.

**Proposta de UX.** Ao entrar pelo link de uma lista e tocar em Salvar, preservar a intenção durante a autenticação e retornar à lista. Evitar duplicar a ação. Se a lista ficar privada nesse intervalo, verificar novamente a permissão.

### Cadastro e personalização

Conta, nome e perfil de leitor são obrigatórios. Foto é opcional. Cada etapa opcional pode ser pulada individualmente sem perder o que já foi preenchido ou impedir a próxima pergunta.

| Etapa, na ordem | Iniciante | Casual | Assíduo |
|---|---|---|---|
| Conta e nome | Obrigatória | Obrigatória | Obrigatória |
| Foto | Opcional | Opcional | Opcional |
| Aparência | Opcional | Opcional | Opcional |
| Perfil de leitor | Obrigatória | Obrigatória | Obrigatória |
| Gêneros favoritos | Opcional | Opcional | Opcional |
| Livros já lidos | Omitir | Opcional | Opcional |
| Leitura atual | Omitir | Opcional | Opcional |
| Metas | Opcional | Opcional | Opcional |
| Encontrar amigos | Opcional | Opcional | Opcional |

O iniciante quer desenvolver o hábito, o casual lê no próprio ritmo e o assíduo já tem uma rotina frequente. A escolha orienta a personalização inicial, sem restringir recursos. O leitor define as próprias metas e pode alterá-las. O sistema pode adaptar recomendações com o uso. Uma sugestão de mudança de título no perfil depende de confirmação do leitor. Não há limiar de páginas aprovado para classificá-lo.

## 3. Biblioteca e diário

| Aba | Responsabilidade |
|---|---|
| Estante | Relação atual entre a pessoa e cada obra, organizada por status. |
| Listas | Coleções automáticas, personalizadas, salvas e, quando disponíveis, colaborativas. |
| Diário | Histórico cronológico de leituras, releituras, avaliações e resenhas de cada época. |
| Anotações | Pensamentos vinculados à obra, experiência de leitura e posição no texto. |

### Status e permissões

| Status | Comportamento esperado | Pode avaliar? |
|---|---|---|
| Quero ler | Inclui a obra na lista automática correspondente. | Não |
| Lendo | Registra páginas, porcentagem e anotações. | Não |
| Pausado | Preserva o ponto de parada e as anotações. | Não |
| Lido | Admite conclusão atual ou cadastro de obra lida antes de usar o app. | Sim, opcional |
| Abandonado | Preserva progresso e anotações. Permite retomar sem exigir motivo. | Sim, opcional |
| Relendo | Abre uma nova experiência e preserva as anteriores. | Sim, pela leitura anterior. A nova experiência recebe nota quando encerrada. |

Somente o usuário altera o status. Oito meses sem registrar páginas não transformam uma leitura em abandono. Um registro de progresso antigo também não pode reabrir automaticamente uma experiência já encerrada.

**Exemplo.** Em 2026, uma pessoa termina um livro, dá 3,5 e escreve uma resenha. Em 2029, inicia uma releitura. A experiência de 2026 continua acessível. Ao terminar e dar 5, a nova leitura recebe seu próprio registro. A edição posterior de um erro de digitação no texto de 2026 não altera o voto vigente.

## 4. Avaliações, resenhas e estatísticas

### Regras decididas

- Uma nota pode ser privada ou pública. A privada entra na média sem identificação pública do autor.
- Uma resenha publicada é pública, inclusive para autores com perfil privado. Rascunhos continuam privados.
- A escala vai de 0,5 a 5, em passos de 0,5. Permitir revisar a nota antes do envio e editar uma resenha sem apagar a publicação.
- Há apenas um voto vigente por usuário e obra, independentemente da edição ou quantidade de releituras. Os registros históricos permanecem no diário.
- **Lido e Abandonado têm o mesmo peso.** A proposta anterior de peso 0,5 para abandono foi descartada. Sem nota, não há voto, nem mesmo um zero.
- Exibir média, quantidade de pessoas que avaliaram e gráfico vertical com dez faixas. Não exibir tabela nem contagens individuais por estrela ao tocar ou passar o cursor.
- Taxa de conclusão, se mantida, fica em área secundária. Somente experiências encerradas entram no denominador. Evitar duplicá-la com uma taxa complementar de abandono.

**Exemplo de cálculo.** Ana deu 3,5 em 2026 e 5 em 2029. Bruno abandonou e deu 2 em privado. Carla apenas registrou o abandono. O resultado é **3,5 de média, duas pessoas e barras nas faixas 2 e 5**. A nota antiga de Ana continua no diário. A publicação não identifica Bruno.

**Proposta técnica.** Distinguir obra, edição, experiência de leitura, progresso datado, voto vigente e texto publicado. Manter uma chave única por usuário e obra no voto vigente. Usar a mesma origem de votos para detalhe, busca, ranking de popularidade e histograma. Não apagar logs históricos para eliminar duplicidade. Definir como ordenar importações antigas antes de migrar.

**Em aberto.** Decidir o que fazer com o voto quando sua leitura de origem for excluída ou retomada, e como tratar uma resenha pública quando a nota anterior era privada. Informar o alcance da publicação antes da confirmação.

### Abuso e credibilidade

Aceitar leituras anteriores ao cadastro impede exigir logs diários como prova. Recomenda-se bloquear duplicidade, limitar envios em massa e analisar padrões suspeitos antes de suspender votos. Uma nota baixa isolada não caracteriza fraude. Verificação de e-mail como condição para contar votos ainda depende de decisão.

## 5. Privacidade e relações sociais

| Relação | Regra |
|---|---|
| Perfil público | Pode ser seguido diretamente. |
| Perfil privado | Exige solicitação e aprovação. Uma solicitação pendente não libera acesso. |
| Seguidor aprovado | Vê o perfil conforme as permissões, sem precisar de reciprocidade. |
| Amigo | Existe quando as duas pessoas se seguem com vínculos ativos. |
| Visitante sem acesso | Vê identificação, foto e contadores de seguidores e seguindo. Não vê estante, favoritos, histórico, listas ou resenhas reunidas no perfil privado. |

Não há contador de amigos nem categoria de melhores amigos. Um perfil privado ainda pode ter uma resenha em destaque na página pública de uma obra. Tornar o perfil privado preserva a visibilidade escolhida para publicações, listas e anotações anteriores. Uma lista pública compartilhada por link continua publicamente acessível enquanto mantiver essa configuração.

**Proposta técnica.** Verificar permissões no servidor em perfil, feed, links diretos e respostas da API. Se uma amizade deixar de ser recíproca, interromper o acesso às atividades exclusivas de amigos. Definir a regra para publicações antigas e seguidores preexistentes na mudança de perfil público para privado.

## 6. Feed e descoberta

A prioridade é acompanhar amigos, depois perfis seguidos e, em seguida, descobrir conteúdo público relevante. Uma resenha popular de terror pode ser recomendada a leitores interessados no gênero. Popularidade sozinha não garante distribuição universal.

| Evento | Distribuição |
|---|---|
| Resenha publicada, avaliação pública, criação de lista pública | Elegível para o feed público. |
| Anotação pública | Elegível com proteção de spoilers. |
| Começou ou terminou um livro, adicionou ao Quero Ler | Três controles independentes, exclusivamente para amigos recíprocos quando ativados. |
| Avanço de páginas, favoritos, metas, conquistas ou sequência | Não gerar publicação automática. |
| Avaliação privada, anotação privada ou rascunho | Nunca publicar. |

**Propostas.** Iniciar os três controles desativados. Agrupar adições em massa e combinar conclusão, avaliação e resenha quando ocorrerem juntas, respeitando o público de cada evento. Se só a resenha for pública, não anexar o histórico privado. O efeito de desativar um evento do feed é impedir sua distribuição. A visibilidade na estante continua subordinada às permissões do perfil.

**Em aberto.** Confirmar se alterações em listas já publicadas geram atividade além da criação da lista. A direção mais recente prioriza a criação. Definir pesos e frequência das recomendações após observar o uso.

## 7. Anotações, comentários e spoilers

A anotação funciona como uma observação escrita à margem do livro. Pode ser pessoal ou compartilhada. A pessoa pode comentar publicações e resenhas. A conversa parte de um conteúdo concreto. Não há necessidade de um fórum independente por capítulo no MVP.

- Registrar a página, calcular a porcentagem quando o total for conhecido e indicar o capítulo quando houver referência confiável.
- Usar o fim do trecho protegido como limite. Entrar no capítulo 12 não significa ter terminado o capítulo 12.
- Tratar como spoiler tanto a revelação explícita quanto uma insinuação que antecipe um acontecimento. Não oferecer reações diretas aos capítulos.
- Permitir denúncia e reavaliar o conteúdo. Uma denúncia isolada não deve excluir automaticamente a publicação para todos.
- Ocultar preventivamente conteúdo suspeito. Aplicar a proteção ao texto, às respostas, às prévias e às notificações.

### Fluxo recomendado para acesso a uma anotação

~~~mermaid
flowchart TD
    A[Solicitar anotação] --> B{Acesso permitido?}
    B -->|Não| C[Negar acesso]
    B -->|Sim| D{Progresso conhecido e suficiente?}
    D -->|Não| E[Mostrar aviso sem trecho]
    D -->|Sim| F{Indício de spoiler posterior?}
    F -->|Sim| E
    F -->|Não| G[Exibir anotação e respostas permitidas]
~~~

Um aviso de spoiler nunca pode contornar uma restrição de privacidade. A revelação voluntária de conteúdo autorizado é uma proposta a validar. Para visitantes sem progresso, recomenda-se ocultar o conteúdo protegido.

**Edições.** Não converter páginas entre papel, e-book e audiolivro por proporção simples. A posição equivalente depende da edição. No MVP, propõe-se confirmação manual do último capítulo concluído quando faltar correspondência confiável. Sumários, OCR e IA são possibilidades futuras. Falta definir a métrica de progresso dos audiolivros e a audiência intermediária das anotações, hoje representada por seguidores no código.

## 8. Listas e compartilhamento

Marcar Quero ler alimenta a lista automática. As listas personalizadas aceitam qualquer livro, inclusive os já lidos, sem alterar seu status. Uma mesma obra pode integrar várias listas. Usuários cadastrados devem poder salvar e curtir listas públicas. Listas colaborativas devem funcionar por convite e aceite. A fase de entrega dessas ações ainda precisa ser confirmada.

Priorizar links públicos com título, descrição, capas e informações das obras. Para divulgação por WhatsApp e Instagram, a proposta é começar com cards de resenhas e listas em 9:16 e depois avaliar 4:5 e 1:1. Nunca inserir trecho protegido, nota privada ou conteúdo restrito na prévia pública.

## 9. Hábitos, progresso e lembretes

| Tema | Regra ou decisão pendente |
|---|---|
| Metas | Páginas por dia e livros por ano independentes, opcionais e editáveis. Nenhum valor obrigatório por perfil. |
| Sequência individual | Uma página lida mantém o dia. Cumprir a meta diária é um evento separado. |
| Histórico | Aceitar registros de qualquer data no diário. O registro de leitura não exige avaliação. |
| Tolerância | Proposta de 48 horas para contar registros retroativos na sequência. Ainda definir início da janela, fuso horário e tratamento da virada do dia. |
| Protetor | Para dias sem leitura. Definir aquisição, uso e recuperação. Recomenda-se aguardar a tolerância antes de consumir uma proteção. |
| Controle do usuário | Sequência discreta e ativada por padrão. Permitir ocultar sequência e acompanhamento diário sem perder o diário ou as demais funções. |
| Notificações | No máximo um lembrete de leitura por dia, sem ameaças de perda. Recomenda-se permitir escolher horário e desativar lembretes. |
| Cooperação | Sem vencedores ou rankings. O congelamento de uma sequência conjunta é uma opção em estudo. Não consumir a proteção pessoal de um amigo pelo outro. |

**Caso crítico.** Hoje o livro está na página 130. O leitor lembra que ontem parou na 110 e lança essa informação. O diário deve registrar a data correta e manter 130 como posição atual. Se o usuário editar o mesmo dia, recalcular os totais sem duplicar páginas. O comportamento de múltiplas sessões no mesmo dia precisa de uma regra explícita.

## 10. Direção de interface

- **Navegação móvel proposta** — Início, Busca, Resenha, Biblioteca e Perfil. Incorporar Anotações à Biblioteca. Mudar o botão central para um menu Criar ainda requer decisão.
- **Desktop** — manter a navegação alinhada à esquerda e ao topo, sem herdar a posição inferior da barra móvel. Testar larguras intermediárias.
- **Configurações** — engrenagem nos cabeçalhos principais, inclusive Início e Perfil. Excluir telas de avaliação. Oferecer Aparência na personalização inicial e depois em Configurações. Automático é o padrão.
- **Retorno** — recomenda-se seta visível nas telas secundárias e suporte ao retorno nativo, preservando contexto, rolagem e rascunhos.
- **Interações** — coração vetorial com curtir e desfazer, balão para comentários, meia estrela acessível por toque e teclado. Mostrar o valor selecionado em texto.

Alternativa de paleta da v2, em validação. Para reproduzir o protótipo, usar [os tokens da interface](tokens.json).

| Uso | Cor clara de referência |
|---|---|
| Publicar, salvar e confirmar | Verde `#176047` |
| Registrar leitura, entrar e criar | Terracota `#B34429` |
| Estrelas, metas e destaques | Amarelo `#F6BF36` |
| Fundo claro e cartões | `#F9F7F0` e `#FFFEFA` |
| Fundo escuro | Verde tinta `#10221C` |

Validar contraste nos dois temas e evitar que a cor seja o único indicador de ação ou estado.

## 11. Diagnóstico da branch e alterações recomendadas

**Manter a base existente.** Autenticação e sessões, catálogo com Open Library e Google Books, histórico de leitura, rascunhos e edição, interações em notas, paginação e listas já oferecem estruturas reutilizáveis. As referências abaixo mostram onde iniciar a revisão. Os nomes das entidades propostas não representam tabelas já criadas.

| Prioridade | Evidência no código | Alteração recomendada |
|---|---|---|
| P0 · privacidade | [Acesso ao perfil](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/services/user_service.go#L61-L96) e [inserção direta de seguidor](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/repositories/user_repository.go#L444-L456) | Separar pedido pendente de vínculo aceito. Limitar a resposta de perfil privado e conferir cada rota relacionada. |
| P0 · voto | [Índices de logs por data](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/migrations/0003_create_logs.up.sql#L15-L16) e [média e gráfico](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/repositories/book_repository.go#L126-L169) | Substituir a contagem de logs públicos por votos vigentes. Remover o arredondamento por `ceil` e separar resenhas publicadas da visibilidade do diário. |
| P0 · status | [Validação de sessão](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/services/diary_service.go#L34-L42) e [criação do log](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/services/log_service.go#L61-L69) | Adicionar Pausado e preservar Abandonado ao avaliar. Impedir votos inelegíveis na API, mesmo se o cliente enviar a requisição diretamente. |
| P0 · histórico | [Modelo de sessões](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/migrations/0012_reading_diary.up.sql) e [atualização de progresso](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/repositories/diary_repository.go#L259-L279) | Aproveitar `is_reread`, preservar registros anteriores e impedir que um lançamento retroativo sobrescreva a posição mais recente ou reabra livro encerrado. |
| P1 · visitante | [Bloqueio pelo login](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/frontend/src/App.tsx#L202-L212) e [rotas de consulta](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/router/router.go#L58-L75) | Aproveitar as rotas públicas já disponíveis. Separar navegação pública de ações autenticadas. |
| P1 · avaliação | [Seletor no modal](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/frontend/src/components/Modals.tsx#L489-L509) e [registro com nota exigida](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/frontend/src/hooks/useBiblioStore.ts#L1365-L1399) | Oferecer dez valores e separar a mudança de status do envio de nota. Manter validação numérica quando houver voto. |
| P1 · biblioteca | [Navegação](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/frontend/src/App.tsx#L22-L29), [tipos](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/frontend/src/types/biblio.ts) e [estante](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/frontend/src/components/LibraryScreen.tsx) | Unificar o mapeamento de `finished` na interface e `read` na API. Organizar as quatro abas e os seis estados visíveis. |
| P1 · feed | [Filtros](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/frontend/src/components/HomeScreen.tsx#L43-L48) e [consulta cronológica](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/repositories/feed_repository.go#L40-L86) | Decidir elegibilidade por audiência antes de ordenar. Adicionar eventos autorizados e tratar reciprocidade e interesses sem perder paginação. |
| P1 · notas | [Visibilidade e interações](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/migrations/0015_social_notes_and_attachments.up.sql) e [consulta de notas](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/repositories/diary_content_repository.go#L70-L105) | Preservar as permissões existentes durante a migração. Adicionar posição protegida e tratamento de edição desconhecida. |
| P1 · metas | [Cálculo da meta diária](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/frontend/src/hooks/useBiblioStore.ts#L552-L562) e [metas persistidas](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/migrations/0012_reading_diary.up.sql#L114-L129) | Persistir meta diária independente, em vez de derivá-la da anual. Definir cálculo de dias e tratamento dos registros antigos. |
| P2 · listas | [Rotas de listas](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/backend/internal/router/router.go#L136-L144) | Reaproveitar operações de criação e edição. Planejar salvamentos, curtidas, convites e compartilhamento por link. |

### Ordem de execução proposta

1. **Fechar regras e proteger dados.** Validar as pendências de privacidade, votos e datas. Mapear obra versus edição e as relações entre `logs`, `reviews` e `reading_sessions`.
2. **Preparar alterações compatíveis.** Criar novas migrações versionadas, manter o histórico e testar a conversão com dados de exemplo. Comparar médias antes e depois. Revisar manualmente os casos sem vínculo confiável entre edições.
3. **Entregar o ciclo individual.** Busca, estante, progresso, leitura encerrada, voto e releitura. Validar os testes P0 antes de ampliar o feed.
4. **Abrir a navegação pública.** Testar visitante, seguidor pendente, aprovado, amigo e autor. Depois conectar listas, atividades e proteção contra spoilers.
5. **Validar a experiência completa.** Onboarding, metas, sequência, temas, acessibilidade, mobile e desktop. Revisar as entregas opcionais conforme os testes com leitores.

## 12. Critérios de aceite

Casos propostos para a equipe executar. As caixas estão abertas porque não houve execução da aplicação nesta revisão.

- [ ] **P0-01** Uma solicitação pendente não libera estante, favoritos, diário ou listas agregadas de um perfil privado. Aceitar libera apenas os campos permitidos.
- [ ] **P0-02** Uma resenha pública continua acessível pela obra quando o autor fecha o perfil. Uma anotação privada permanece inacessível por link direto.
- [ ] **P0-03** Reproduzir o exemplo de Ana, Bruno e Carla da seção 4. Confirmar média 3,5, dois votos, anonimato público de Bruno e preservação do histórico de Ana.
- [ ] **P0-04** Abandonar sem nota, avaliar depois e conferir que o livro permanece abandonado. Recusar voto de uma primeira leitura ainda em andamento.
- [ ] **P0-05** Registrar ontem depois de hoje e editar ontem duas vezes. Não regredir a página, reabrir uma leitura encerrada nem duplicar progresso.
- [ ] **P0-06** Conferir uma anotação do capítulo 12 como leitor no capítulo 8, no início do 12 e após concluir o 12. Conferir também respostas, notificações e prévias.
- [ ] **P1-01** Abrir lista pública sem login, navegar pela obra, solicitar salvamento e verificar a autenticação. Um link privado não expõe conteúdo.
- [ ] **P1-02** Testar as dez notas de 0,5 a 5. Uma nota 3,5 aparece na sétima faixa. Uma obra sem votos exibe estado vazio.
- [ ] **P1-03** Com o compartilhamento de início ativado, apenas um amigo recíproco recebe a atividade. Desativado, ninguém recebe. Testar os outros dois controles separadamente.
- [ ] **P1-04** Um iniciante pode pular gêneros, definir metas e pular amigos. Um assíduo pode pular livros anteriores e ainda cadastrar a leitura atual.
- [ ] **P1-05** Uma página mantém o dia mesmo sem cumprir a meta. Desativar a sequência preserva o diário e remove os indicadores diários. Testar a tolerância nos dois lados do limite escolhido.
- [ ] **P1-06** Testar os dois temas em larguras de 320, 390, 768 e 1366 px. Verificar barra, retorno, teclado, rascunhos e navegação sem tela vazia.

## 13. Decisões a fechar antes do desenvolvimento

| Tema | Pergunta que precisa de resposta |
|---|---|
| Voto vigente | Ao excluir a última avaliação, restauramos o voto anterior ou removemos o voto da média? |
| Releitura | Como ordenar duas experiências sem data exata? O que acontece com uma avaliação de abandono quando a leitura é retomada? |
| Privacidade | Quem já seguia o perfil continua aprovado ao torná-lo privado? Anotações restritas atendem seguidores aprovados, amigos ou ambos? |
| Spoilers | Quando liberar manualmente conteúdo protegido? Como tratar livros sem capítulos e edições sem equivalência? |
| Sequência | As 48 horas começam no fim do dia local ou em outro marco? Como lidar com viagens, protetores e dias corrigidos? |
| MVP | Quais funções de listas, compartilhamento e cooperação entram no lançamento? |
| Pesquisa | Que dificuldade concreta afastou cada leitor dos apps anteriores? Consegue registrar uma leitura e decidir o que compartilhar sem ajuda? |

**Próxima discussão do Grill Me** — pergunta 29, sobre conquistas e recompensas, quando a equipe decidir retomar o assunto.

## 14. Documentação a sincronizar após aprovação

| Arquivo | Revisão |
|---|---|
| [README.md](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/README.md) e [ideologia-aplica.md](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/ideologia-aplica.md) | Posicionamento, autonomia, cooperação e nome Lume. |
| [Plano-de-desenvolvimento.md](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/Plano-de-desenvolvimento.md) | Dependências, escopo confirmado e critérios de aceite. |
| [endpoints-api.md](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/endpoints-api.md) | Contratos de voto, permissões e status. Identificar separadamente rotas planejadas e disponíveis. |
| [paginas-interface.md](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/paginas-interface.md) | Visitantes, onboarding, biblioteca, gráfico, estados vazios e retornos. |
| [pagina-configuracoes.md](https://github.com/brenofcunha/Biblio-Talk/blob/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79/pagina-configuracoes.md) | Privacidade, audiência de amigos, metas, sequência, tema e lembretes. |

A equipe pode usar este documento como referência para revisar os guias acima. Sua inclusão no repositório e qualquer mudança de implementação dependem de decisão dos responsáveis.
