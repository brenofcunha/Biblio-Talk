# Guia de criação da página de configurações do Biblio-Talk

## Objetivo do documento

Este documento é o briefing para criar a área de configurações do Biblio-Talk.
Complementa o guia [`paginas-interface.md`](./paginas-interface.md), detalhando
as páginas de edição de perfil, privacidade, sessões e segurança e dados da conta.

A interface deve permitir que a pessoa gerencie sua identidade, controle o que
compartilha e personalize sua experiência de leitura sem confundir conteúdo
privado com conteúdo publicado.

As integrações abaixo foram extraídas do guia de interface, que referencia
[`endpoints-api.md`](./endpoints-api.md). O contrato completo da API não foi
consultado diretamente. Funcionalidades adicionais são propostas e devem ter
seus contratos validados antes da implementação.

## Organização da página

Utilizar uma navegação lateral no desktop e uma lista de categorias no mobile.
A área de configurações funciona como ponto de acesso às páginas existentes,
sem exigir uma nova página independente na contagem original de 22 páginas.

| Categoria | Acesso | Prioridade |
|---|---|---|
| Editar meu perfil | Autenticado | Obrigatória |
| Privacidade | Autenticado | Obrigatória |
| Sessões e segurança | Autenticado | Obrigatória |
| Dados e encerramento da conta | Autenticado | Obrigatória |
| Preferências de leitura | Autenticado | Parcial; metas e favoritos existentes |
| Aparência e acessibilidade | Autenticado | Proposta; preferências locais |
| Spoilers e conteúdo | Autenticado | Proposta; depende de validação |
| Notificações | Autenticado | Futura |
| Importar histórico de leitura | Autenticado | Futura; depende de contrato |
| Idioma e região | Autenticado | Futura |
| Ajuda e suporte | Autenticado | Proposta; depende de conteúdo e canais |

## Fluxo de navegação visual

O diagrama representa a organização das configurações em categorias. Os grupos
são elementos de navegação, não novas páginas. As caixas tracejadas indicam
funcionalidades propostas ou futuras, sujeitas à validação de escopo e integração.

```mermaid
flowchart TD
    A[Meu perfil] --> B[Configurações]
    B --> C[Conta]
    B --> D[Personalização]
    B --> E[Privacidade]
    B --> F[Geral]
    C --> C1[Editar perfil]
    C --> C2[Sessões e segurança]
    C --> C3[Dados e encerramento]
    D --> D1[Preferências de leitura]
    D --> D2[Aparência e acessibilidade]
    D --> D3[Idioma e região]
    E --> E1[Visibilidade do conteúdo]
    E --> E2[Spoilers e conteúdo]
    F --> F1[Notificações]
    F --> F2[Importar histórico]
    F --> F3[Ajuda e suporte]
    F --> F4[Sair da conta]
    classDef future stroke-dasharray: 5 5
    class D2,D3,E2,F1,F2,F3 future
```

Preferências de leitura têm suporte parcial (metas e favoritos); a saída da
conta depende da validação do contrato de autenticação.

### Fluxo de salvamento

```mermaid
flowchart TD
    A[Abrir categoria] --> B[Carregar configurações]
    B --> C[Alterar preferências]
    C --> D{Dados válidos?}
    D -->|Não| E[Exibir erro de validação]
    E --> C
    D -->|Sim| F[Salvar alterações]
    F --> G{Salvamento confirmado?}
    G -->|Não| H[Exibir erro e preservar alterações]
    H --> F
    G -->|Sim| I[Exibir confirmação]
    I --> J[Voltar às configurações]
```

Para operações destrutivas, exigir confirmação explícita antes do envio.

## Especificação por categoria

### 1. Editar meu perfil

**Objetivo:** permitir que a pessoa personalize sua identidade pública e seus
destaques literários.

**Elementos necessários**

- Nome público, bio, avatar, banner e localização.
- Escolha de até quatro livros favoritos.
- Configuração do desafio anual e sua visibilidade.
- Pré-visualização do perfil, validação de limites e confirmação do salvamento.

**Integração**

- `GET /api/v1/users/me`.
- `PUT /api/v1/users/me/profile`.
- `PUT /api/v1/users/me/favorites` com `bookIds`.
- `PUT /api/v1/users/me/annual-challenge`.

**Limite atual:** o guia não descreve contratos para alteração de e-mail,
nome de usuário ou vinculação de contas externas. Validar essas operações
antes de oferecer os respectivos formulários.

### 2. Privacidade

**Objetivo:** oferecer controle explícito sobre as informações que outras
pessoas podem visualizar.

**Elementos necessários**

- Controles separados para perfil, diário, progresso, estante, notas,
  comentários, listas, estatísticas e favoritos.
- Explicação do impacto de cada configuração e indicação de visibilidade.
- Diferenciação entre notas privadas, rascunhos e conteúdo publicado.
- Feedback de salvamento e erro, sem apresentar uma alteração como concluída
  antes da confirmação da API.

**Integração**

- `GET /api/v1/users/me` para carregar as preferências.
- `PUT /api/v1/users/me/privacy` para salvar o objeto completo; os nove campos
  são obrigatórios.
- `PUT /api/v1/reviews/:id/privacy` para preferências de uma resenha específica,
  no editor de resenhas, não como configuração global.

**Limites atuais:** confirmar os valores aceitos para cada campo de privacidade
no contrato da API. Não presumir opções como “somente seguidores”. As preferências
de interação das novas resenhas ainda não estão conectadas às rotas de interação.

**Bloqueio da API:** bloqueio e silenciamento de usuários, denúncias, permissões
para mensagens diretas e histórico de alterações de privacidade não possuem
contratos confirmados no guia. Não oferecer essas ações como funcionais.

### 3. Sessões e segurança

**Objetivo:** permitir que a pessoa proteja sua conta e encerre acessos ativos.

**Elementos necessários**

- Formulário de alteração de senha com validação e opção de exibir senha.
- Lista de sessões ativas, identificação da sessão atual e validade.
- Ação para revogar uma sessão ou todas as outras sessões.
- Confirmação para revogação em massa e retorno ao login se a sessão atual
  for revogada.

**Integração**

- `PUT /api/v1/auth/password`.
- `GET /api/v1/auth/sessions`.
- `DELETE /api/v1/auth/sessions/:id`.
- `DELETE /api/v1/auth/sessions` revoga as demais sessões e preserva a atual.

**Limite atual:** a API não registra nome do dispositivo, navegador ou
localização da sessão.

**Bloqueio da API:** autenticação em dois fatores e alertas de novos acessos
são propostas futuras, sem contratos confirmados no guia.

### 4. Dados e encerramento da conta

**Objetivo:** permitir acesso aos dados pessoais e exclusão consciente da conta.

**Elementos necessários**

- Explicação do conteúdo da exportação e ação para solicitar/baixar os dados.
- Área de consentimentos aplicáveis.
- Seção separada para exclusão definitiva, com consequências e confirmação
  explícita.
- Estados de processamento, sucesso e erro.

**Integração**

- `GET /api/v1/users/me/data-export`.
- `POST /api/v1/users/me/consent`.
- `DELETE /api/v1/users/me` após confirmação explícita.

**Limite atual:** não presumir formato de exportação, prazo de recuperação ou
possibilidade de desativação temporária sem contrato definido.

### 5. Preferências de leitura

**Objetivo:** permitir que a pessoa adapte a experiência aos seus hábitos
literários.

**Elementos necessários**

- Atalho para editar livros favoritos e desafio anual.
- Atalho para configurar metas anuais/mensais de livros ou páginas na página
  de metas e estatísticas.
- Como propostas futuras: gêneros favoritos, idiomas de leitura, formatos
  preferidos (físico, e-book e audiobook) e personalização de recomendações.
- Como preferência visual proposta: exibir progresso em páginas ou percentual,
  quando o total de páginas for conhecido.

**Integração**

- `GET /api/v1/users/me/goals?year={ano}`.
- `PUT /api/v1/users/me/goals`.
- `PUT /api/v1/users/me/favorites`.
- `PUT /api/v1/users/me/annual-challenge`.

**Limite atual:** a API salva metas, mas não calcula seu progresso. Não exibir
resultados fictícios nem duplicar os formulários das páginas existentes.

**Bloqueio da API:** gêneros, formatos, idiomas preferidos e personalização
de recomendações precisam de contratos de persistência e regras de produto.

### 6. Aparência e acessibilidade

**Objetivo:** adaptar a apresentação da interface às preferências da pessoa.

**Elementos necessários (proposta)**

- Tema claro, escuro ou automático, seguindo o sistema.
- Preferência de exibição da biblioteca em grade ou lista.
- Respeito às preferências de redução de movimento e tamanho de texto.
- Contraste adequado, navegação por teclado e foco visível.

**Integração proposta**

- Implementar preferências visuais no frontend, com persistência local quando
  aplicável, sem exigir um endpoint para a primeira versão.

**Limite atual:** não prometer sincronização dessas preferências entre
dispositivos sem um contrato de armazenamento na conta.

### 7. Spoilers e conteúdo

**Objetivo:** proteger a experiência de leitura sem impedir a descoberta de
resenhas e discussões literárias.

**Elementos necessários (proposta)**

- Ocultar por padrão o texto de resenhas sinalizadas como spoiler.
- Exibir aviso e ação explícita para revelar o conteúdo.
- Preferência para manter spoilers ocultos em livros que a pessoa está lendo.
- Filtro de conteúdo sensível, condicionado à existência de classificação.

**Integração**

- Utilizar o indicador de spoiler disponível nos registros/resenhas retornados
  pela API, quando presente.
- `GET /api/v1/users/me/reading-sessions` como fonte das leituras em andamento.

**Limite atual:** a proteção depende da sinalização de spoilers e da associação
com o livro. Não prometer identificação automática de spoilers não marcados.

**Bloqueio da API:** validar persistência das preferências globais, sinalização
de spoilers em comentários e classificação de conteúdo sensível.

### 8. Notificações

**Objetivo:** permitir que a pessoa escolha quais atividades deseja acompanhar.

**Elementos necessários (proposta futura)**

- Controles para novos seguidores, curtidas, comentários e menções.
- Lembretes de leitura, metas e lançamentos de livros.
- Preferências por canal: aplicativo, push e e-mail.
- Separação entre comunicações opcionais e avisos essenciais da conta.

**Bloqueio da API:** a central de notificações é uma área futura no guia de
interface. Definir eventos, canais, preferências e persistência antes de
habilitar controles de notificação.

### 9. Importar histórico de leitura

**Objetivo:** facilitar a migração de registros de outras plataformas literárias.

**Elementos necessários (fase futura)**

- Seleção da origem, pré-visualização e correspondência com livros do catálogo.
- Revisão de datas, status e registros antes de confirmar o lote.
- Resumo de importação, erros e quantidade de registros gravados.

**Integração atual**

- `POST /api/v1/users/me/reading-history/import` com 1–500 entradas com `bookId`
  válido.
- `GET /api/v1/users/me/reading-history/import/:jobId`.

**Bloqueio da API:** não existe importação direta de arquivos de serviços
externos. Goodreads e StoryGraph são sugestões de origem; definir formato,
resolução de ISBN/título e correspondências ambíguas antes de oferecer upload.
A importação atual é atômica: se houver erro, nenhum item do lote é gravado.

### 10. Idioma e região

**Objetivo:** adaptar a interface e a descoberta de conteúdo ao idioma da pessoa.

**Elementos necessários (proposta futura)**

- Idioma da interface, formato de data e idioma preferencial de conteúdo.

**Limite atual:** validar a disponibilidade de traduções e a persistência local.
Filtros de idioma no feed dependem de suporte da API não confirmado no guia.

### 11. Ajuda, suporte e sobre

**Objetivo:** facilitar o acesso a informações institucionais e canais de ajuda.

**Elementos necessários (proposta)**

- Perguntas frequentes, termos de uso, política de privacidade e diretrizes
  da comunidade.
- Canal de contato, reporte de bugs e sugestões de funcionalidades.
- Solicitação de inclusão ou correção de livros no catálogo.
- Versão do aplicativo, quando disponível.

**Limite atual:** publicar apenas links, documentos e canais reais. Formulários
internos de suporte e correção de catálogo dependem de integração confirmada.

## Componentes e estados que devem ser desenhados

- Navegação responsiva entre categorias e indicação da seção selecionada.
- Campos de formulário, seletores, controles de alternância e textos auxiliares.
- Estados de carregamento, salvamento, sucesso, erro e recurso indisponível.
- Confirmações para alteração de senha, revogação de sessões e exclusão de conta.
- Aviso de alterações não salvas quando aplicável.
- Acesso ao fluxo de saída da conta, utilizando a autenticação existente após
  validar seu contrato.

## Critérios de entrega para o designer

1. Wireframes desktop e mobile da área de configurações e suas categorias.
2. Hierarquia visual, navegação, campos, ações e textos explicativos.
3. Estados de carregamento, sucesso, erro e confirmação.
4. Anotação dos endpoints que alimentam cada bloco.
5. Distinção consistente entre conteúdo privado e público.
6. Separação entre funcionalidades obrigatórias e propostas futuras.
7. Validação de acessibilidade e confirmação de operações destrutivas.

Não desenhar ações sem suporte como se fossem funcionais. As categorias futuras
não alteram a contagem de páginas do guia original até que seu escopo seja
aprovado. Validar os contratos em `endpoints-api.md` antes da implementação.
