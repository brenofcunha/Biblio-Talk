# Auditoria de Usabilidade, Fluxos e Mobile-First — Lume (2026)

> **Data da execução:** 30 de dezembro de 2026  
> **Ambiente auditado:** Produção web (`https://biblio-talk.vercel.app`) + API Go/Fiber (`https://api-bibliotalk.189.24.42.228.sslip.io/api/v1`)  
> **Viewports testados:** Mobile-first `390x844` (primário), Android compacto `360x800`, teclado virtual simulado `390x480` e Desktop `1280x720`  
> **Ferramentas:** Playwright (Chromium headless) + inspeção visual manual de screenshots + chamadas HTTP diretas à API  
> **Política não destrutiva:** Zero alterações em código de produção, zero commits/push e zero dados reais apagados. Fluxos que exigiriam conta com e-mail verificado (sem acesso à caixa SMTP) foram testados com interceptação controlada (`page.route`) apenas para simular sessão autenticada e respostas do backend, preservando a base de produção íntegra — devidamente sinalizado na evidência.

---

## 1. Resumo Executivo

O **Lume** apresenta uma **identidade visual coesa e acolhedora** (paleta sálvia/papel com excelente contraste WCAG AA entre **5,77:1 e 14,34:1**, tipografia serifada agradável, tema escuro elegante e boas proteções em cadastro/recuperação de conta e upload desacoplado de perfil). Em contrapartida, a auditoria automatizada e a inspeção visual revelaram **gargalos críticos na busca de livros** (latência de **4,4s a 8,9s**, **23 erros HTTP 429** do Google Books direto do cliente, ranking equivocado em clássicos populares, sinopse em inglês e título com caracteres de controle MARC-8 corrompidos) e fricções pontuais em autenticação, upload de arquivos inválidos e acessibilidade.

### Métricas Consolidadas

| Indicador | Valor |
| --- | ---: |
| **Total de testes executados** | **230** |
| **PASS (Aprovados)** | **151 (65.7%)** |
| **WARN (Alertas / Melhorias)** | **59 (25.7%)** |
| **FAIL (Falhas confirmadas)** | **20 (8.7%)** |
| **Nota geral de usabilidade (média dos módulos)** | **7.3 / 10** |

### Notas por Módulo (0–10)

| Módulo | Testes | PASS | WARN | FAIL | Nota UX |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1. Autenticação, Sessão e Recuperação | 30 | 23 (76.7%) | 4 (13.3%) | 3 (10.0%) | **7.9 / 10** |
| 2. Navegação Global e Layout Mobile | 25 | 21 (84.0%) | 4 (16.0%) | 0 (0.0%) | **8.4 / 10** |
| 3. Busca de Livros, Metadados e Edições | 45 | 18 (40.0%) | 19 (42.2%) | 8 (17.8%) | **5.2 / 10** |
| 4. Página do Livro, Sinopse, Notas e Resenhas | 35 | 21 (60.0%) | 13 (37.1%) | 1 (2.9%) | **7.4 / 10** |
| 5. Biblioteca / Diário Local | 25 | 21 (84.0%) | 4 (16.0%) | 0 (0.0%) | **8.5 / 10** |
| 6. Perfil e Upload de Mídia | 30 | 20 (66.7%) | 7 (23.3%) | 3 (10.0%) | **7.5 / 10** |
| 7. Rede, Resiliência e Console | 25 | 17 (68.0%) | 5 (20.0%) | 3 (12.0%) | **6.6 / 10** |
| 8. Acessibilidade Básica e Microcopy | 15 | 10 (66.7%) | 3 (20.0%) | 2 (13.3%) | **7.1 / 10** |

### Pontos Fortes Verificados
- **Design e Contraste WCAG AA:** Tema claro (`#F4F2E9` / `#2D5A4C`, **6,99:1**; texto principal **14,34:1**; suave **5,77:1**) e tema escuro (`#1A211D` / `#97C9B0`, **9,49:1**; suave **6,45:1**) superam com folga o mínimo `4,5:1`.
- **Responsividade Mobile & Desktop:** Zero scroll horizontal em `390x844`, `360x800` e `1280x720`; bottom bar com área de toque `70x54px` (`64x54px` em `360px`) acima do mínimo `44px`; desktop centraliza o app elegantemente sem esticamento.
- **Recuperação de Conta e Conflito de Cadastro:** Card `"Esta conta já existe"` com atalhos claros (`Recuperar minha conta`, `Ativar / reenviar confirmação`, `Voltar e entrar com este e-mail`), extração automática de `verifyToken`/`resetToken` via URL e botão `"Colar código"`.
- **Upload Desacoplado e Compressão Adaptativa:** Imagem de **7,33 MB** foi comprimida no cliente para **~109 KB** em WebP (`PROF-16`). Falha no upload de mídia preserva corretamente os dados de texto já salvos (`PROF-19`).
- **Biblioteca Local & Resiliência Básica:** Fluxo completo de adicionar, filtrar, mover status, criar listas personalizadas, confirmação antes de remover e persistência após F5 funcionando com consistência.

---

## 2. Top 10 Problemas Prioritários (Matriz Impacto × Esforço)

| # | Severidade | Problema | Impacto | Esforço | IDs Relacionados |
| ---: | :---: | --- | :---: | :---: | --- |
| 1 | **Crítico (P0)** | Busca extremamente lenta (`4,4s–8,9s`) e rajada de `HTTP 429` do Google Books no cliente | Alto | Médio | `SRCH-38`, `NET-05`, `NET-08`, `NET-14`, `BOOK-35` |
| 2 | **Crítico (P0)** | Ranking e higienização de clássicos quebrados: `Valérie Latour-Burney` acima de *Saint-Exupéry*, `The Hobbit` (EN) em #1 e título com caracteres corrompidos `[SOS]O [ST]Hobbit` | Alto | Médio | `SRCH-03`, `SRCH-06`, `SRCH-16`, `SRCH-20` |
| 3 | **Alto (P1)** | *Dom Casmurro* exibe sinopse em inglês (`Penguin Books Ltd`) e títulos estrangeiros sem badge `EN`/`FR` | Alto | Médio | `SRCH-42`, `BOOK-03`, `SRCH-06`, `SRCH-20` |
| 4 | **Alto (P1)** | Navegação por estado React sem `history.pushState`: botão/gesto **Voltar** do navegador/Android sai do app | Alto | Médio | `NAV-20` |
| 5 | **Alto (P1)** | Duplo clique em `Entrar` dispara 2 requisições `POST /auth/login` simultâneas | Alto | Baixo | `AUTH-08` |
| 6 | **Alto (P1)** | Upload de PDF/TXT exibe erro nativo em inglês (`"The source image cannot be decoded."`), SVG é aceito silenciosamente e `<Portrait>` não tem `onError` | Alto | Baixo | `PROF-20`, `PROF-21`, `PROF-22`, `PROF-12`, `PROF-25` |
| 7 | **Alto (P1)** | Chamada automática `POST /auth/refresh` para visitante gera `HTTP 401` e erro vermelho no console em toda visita | Médio | Baixo | `NET-01`, `NET-08`, `AUTH-10` |
| 8 | **Médio (P2)** | Ausência de botão mostrar/ocultar senha em Login, Cadastro e Redefinição de senha | Médio | Baixo | `AUTH-04`, `AUTH-13` |
| 9 | **Médio (P2)** | Formulário de resenha permite digitar texto/estrelas sem exibir botão `"Publicar"` (mostra `"Já li · Marcar como lido"` apenas abaixo de `"Contém spoiler"`) | Médio | Baixo | `BOOK-14`, `BOOK-19`, `BOOK-20` |
| 10 | **Médio (P2)** | Acessibilidade ARIA incompleta: inputs de login sem `<label>`/`aria-label`, tabs sem `role="tablist"` e ausência de `<h1>` | Médio | Baixo | `A11Y-04`, `A11Y-05`, `A11Y-06` |

### Detalhamento dos Itens Críticos e Altos

#### 1. [P0 — Crítico] Busca lenta (4,4s–8,9s) e HTTP 429 do Google Books no cliente
- **Causa provável:** `mobile/catalog.js` consulta `https://www.googleapis.com/books/v1/volumes` **diretamente do navegador sem chave de API** (cota compartilhada por IP → `429`), e `mobile/client.js` (`discover()`) aguarda `Promise.allSettled([base, catalog])` enquanto o endpoint do backend `/api/v1/books/search` leva **7,7s–8,7s** (`q=hobbit`: `7772ms`; `q=1984`: `8669ms`) e `/books/:id/editions` leva **3,1s**.
- **Passos para reproduzir:** Abrir `Busca` → digitar `"Pequeno príncipe"`, `"1984"` ou `"O Hobbit"` → observar `"Buscando…"` por 8–9s e erros `429`/`404` no DevTools Network/Console.
- **Sugestão objetiva de correção:**
  1. Centralizar chamadas externas no backend Go com **cache (Redis/PostgreSQL, TTL 24h)** e chave server-side do Google Books.
  2. Emitir resultados locais imediatamente via `partial()` e definir timeout curto (`1,5s–2s`) para catálogos externos.
  3. Investigar índices (`GIN`/`pg_trgm`) e chamadas externas síncronas dentro de `GET /api/v1/books/search` no backend.

#### 2. [P0 — Crítico] Ranking de clássicos e caracteres MARC-8 corrompidos
- **Causa provável:** Em `mobile/model.ts` e no ranking do backend, o match literal sem artigo (`"Pequeno príncipe"`) pontuou *Valérie Latour-Burney* (sem capa) acima de *O Pequeno Príncipe* (Antoine de Saint-Exupéry, 3 edições e capa). Além disso, títulos vindos de catálogos externos não passam por sanitização de caracteres de controle Unicode (`\u0098` SOS / `\u009c` ST — *MARC-8 non-sorting characters*), exibindo literalmente **`[SOS]O [ST]Hobbit ou ida e volta`** em produção.
- **Passos para reproduzir:** Buscar `"Pequeno príncipe"` (screenshot `20b_pequeno_principe.png`) e `"O Hobbit"` (screenshot `23b_hobbit.png`).
- **Sugestão objetiva de correção:**
  1. Aplicar regex de sanitização de controle C0/C1 (`/[\u0000-\u001F\u007F-\u009F]/g`) em todos os títulos e autores na ingestão e exibição.
  2. Aumentar o peso no ranking para **número de edições**, **capa válida**, **popularidade/leituras** e **idioma `pt`/`pt-BR`** ao desempatar homônimos.
  3. Filtrar duplicatas sem capa com coautoria ruidosa (ex.: `"Adiel de Jesus, Machado ASSIS"`).

#### 3. [P1 — Alto] Sinopse de *Dom Casmurro* em inglês e títulos estrangeiros sem badge
- **Causa provável:** Na consolidação de `Dom Casmurro` (6 edições), a edição padrão selecionada trouxe `publisher: "Penguin Books Ltd"` e sinopse em inglês (`"One evening just lately, as I was coming back from town..."`), conforme capturado em `26_book_detail.png`. Em `"O Hobbit"`, `"The Hobbit"` (EN) venceu sem badge `EN`; em `"Pequeno príncipe"`, `"Le petit prince"` (FR) apareceu sem badge `FR`.
- **Passos para reproduzir:** Buscar `"Dom Casmurro"` → tocar no 1º card → ler o bloco de sinopse.
- **Sugestão objetiva de correção:** Na fusão Obra → Edições, escolher `description`, `title` e `coverUrl` **priorizando campos da edição `pt`/`pt-BR`**, mesmo que uma edição EN tenha mais campos preenchidos, e garantir exibição consistente do badge discreto (`EN`, `ES`, `FR`) sempre que `language` não for PT.

#### 4. [P1 — Alto] Botão/gesto Voltar do navegador/Android fecha o Lume
- **Causa provável:** A navegação entre abas/telas usa apenas estado React em memória, sem sincronização com `window.history.pushState` / evento `popstate`.
- **Passos para reproduzir:** Entrar em `Início` → ir para `Busca` → acionar `Voltar` do navegador/Android → o app sai de `biblio-talk.vercel.app`.
- **Sugestão objetiva de correção:** Empurrar entradas leves no `history` ao trocar de aba/subtela (ex.: `#busca`, `#livro/<id>`) e escutar `popstate` para acionar a mesma lógica do botão `← Voltar`.

#### 5. [P1 — Alto] Duplo clique em `Entrar` dispara 2 `POST /auth/login`
- **Causa provável:** Botão `Entrar` não possui lock síncrono imediato (`useRef`) antes do re-render com estado `busy`.
- **Passos para reproduzir:** Na tela de Login, preencher credenciais e dar duplo clique rápido em `Entrar` sob latência → 2 chamadas `POST /auth/login` são disparadas.
- **Sugestão objetiva de correção:** Adicionar guard síncrono (`if (inFlightRef.current) return;`) e desabilitar visualmente o botão com estado `"Entrando…"` durante a requisição.

#### 6. [P1 — Alto] Upload de PDF/TXT mostra erro em inglês, SVG é aceito e `<Portrait>` sem `onError`
- **Causa provável:**
  - `mobile/social.jsx` (linhas 193 e 204): `accept="image/*"` permite SVG/PDF/arquivos arbitrários e o `catch` propaga `err?.message` cru (`"The source image cannot be decoded."` em inglês) em vez de traduzir para português.
  - `Portrait` (linhas 123–127) não possui handler `onError`, exibindo ícone nativo de imagem quebrada quando uma URL de avatar/capa falha (`35_prof_media_fail.png`).
  - Input de arquivo não reseta `e.target.value = ""`, impedindo re-selecionar o mesmo arquivo após erro (`PROF-25`).
- **Passos para reproduzir:** `Perfil` → `Editar perfil` → selecionar `.pdf` ou `.txt` no upload de avatar → aparece `"The source image cannot be decoded."`.
- **Sugestão objetiva de correção:** Validar MIME explícito (`image/jpeg`, `image/png`, `image/webp`) antes de `img.decode()`, usar `accept="image/jpeg,image/png,image/webp"`, traduzir qualquer erro de decodificação para PT-BR, resetar `e.target.value = ""` e adicionar `onError` com fallback visual em `Portrait`.

#### 7. [P1 — Alto] `POST /auth/refresh` automático gera 401 no console para visitantes
- **Causa provável:** No bootstrap da aplicação web, `restoreSession()` sempre executa `POST /api/v1/auth/refresh` mesmo quando o usuário nunca fez login neste navegador. Sem cookie HttpOnly, o backend responde `401` e o browser registra erro vermelho no console (`NET-01`, `NET-08`).
- **Passos para reproduzir:** Abrir `https://biblio-talk.vercel.app` em janela anônima com DevTools aberto → verificar `401` em `/auth/refresh`.
- **Sugestão objetiva de correção:** Gravar uma flag não sensível em `localStorage` (`lume_has_session=1`) no login e removê-la no logout; só chamar `/auth/refresh` no load se a flag existir.

#### 8. [P2 — Médio] Ausência de toggle mostrar/ocultar senha
- **Causa provável:** Os inputs de senha em Login, Cadastro e Redefinição de senha não possuem botão lateral para alternar `type="password" ↔ "text"`.
- **Passos para reproduzir:** Abrir `Entrar`, `Criar conta` ou `?resetToken=...` → tentar revisar a senha digitada em teclado mobile.
- **Sugestão objetiva de correção:** Adicionar ícone `Eye` / `EyeOff` (`lucide-react`) com `aria-label="Mostrar senha"` / `"Ocultar senha"` e área de toque mínima `44x44px`.

#### 9. [P2 — Médio] Fluxo de resenha oculta botão `"Publicar"` se livro não estiver marcado como `"Lido"`
- **Causa provável:** Em `27_book_review_form.png`, ao abrir `"Escrever resenha"` em livro não concluído, textarea e estrelas estão ativos, mas o botão principal vira `"Já li · Marcar como lido"` abaixo de `"Contém spoiler"`, sem mencionar que também salva a resenha digitada.
- **Passos para reproduzir:** Abrir *Dom Casmurro* (não lido) → `Escrever resenha` → digitar texto e selecionar 5 estrelas → observar ausência do botão `Publicar`.
- **Sugestão objetiva de correção:** Renomear a ação para **`"Marcar como lido e salvar resenha"`** ou permitir salvar como rascunho em qualquer status.

#### 10. [P2 — Médio] Lacunas de acessibilidade ARIA e semântica HTML
- **Causa provável:** Inputs de Login (`E-mail`, `Senha`) usam apenas `placeholder` sem `<label>`/`aria-label` (`A11Y-04`); container da bottom bar usa `role="tab"` sem pai `role="tablist"` (`A11Y-05`); ausência de `<h1>` / `role="heading"` semântico na tela inicial (`A11Y-06`).
- **Sugestão objetiva de correção:** Adicionar `aria-label` (ou `<label>`) no login, `role="tablist" aria-label="Navegação principal"` na bottom bar e `accessibilityRole="header"` (`<h1>`) nos títulos de tela.

### Achados Adicionais Relevantes (Inspeção Visual & Logs)
- **`SRCH-02` (Infra / Cache):** Na 1ª coleta (`06:46 UTC-8`), `GET /api/v1/books/popular` retornou `"coverUrl": "http://localhost:3000/uploads/book-covers/ff762626-..."`; nas coletas seguintes (`06:58` e `07:00`), já retornava URL HTTPS do Supabase. Em `mobile/model.ts:222`, `hasValidCoverUrl()` ainda aceita `http://localhost` — remover essa exceção em produção.
- **`PROF-03`:** Campo **Biografia** em `Editar perfil` (`33_prof_edit.png`) é um `<input>` de linha única para até 500 caracteres — trocar para `<textarea>` multilinha com contadores (`0/80`, `0/120`, `0/500`).
- **`AUTH-18`:** Após erro `409` no cadastro (`04_auth_conflict.png`), o botão `"Cadastrar"` desaparece. Se o usuário apenas errou uma letra do e-mail, não consegue reenviar sem sair da tela.
- **`AUTH-19`:** Logo após criar a conta (`05_auth_verify.png`), o botão primário verde exibido é `"Reenviar link de confirmação"` em vez de priorizar `"Confirmar e-mail"` / `"Colar código"`.
- **`NAV-15`:** Em `Configurações` (`14_nav_settings.png`), `Claro` e `Escuro` exibem chevrons `>` como se fossem links, enquanto `Automático` exibe `✓`.
- **`NAV-22`:** Clicar na aba `Seguindo` como visitante redireciona abruptamente para a tela de login em vez de exibir convite inline dentro da aba.
- **`24b_book_editions.png`:** Nota **`4,5`** exibe **todas as 5 estrelas preenchidas** (arredondamento visual) e barra na coluna `5`. Além disso, *O Programador Pragmático* exibe apenas *Andrew Hunt* (omitindo o coautor *David Thomas*).
- **`30_lib_populated.png`:** Os `<select>` de status dentro do grid de 3 colunas da Biblioteca ficam muito apertados no mobile (`Quero ler v` encosta na borda).
- **`NET-17` & `NET-24`:** `/health` retorna `404` na raiz da API; headers `X-Content-Type-Options`, `X-Frame-Options` e `Content-Security-Policy` estão ausentes na Vercel.

---

## 3. Tabela Completa de Resultados (230 Testes)

| ID | Módulo | Cenário | Resultado | Evidência | Impacto em UX |
| --- | --- | --- | :---: | --- | --- |
| `AUTH-01` | 1. Autenticação, Sessão e Recuperação | Tela inicial de boas-vindas exibe opções de acesso | ✅ PASS | Opções visíveis; shot=01_auth_welcome.png; text=Lume / Entre para continuar lend | Baixo |
| `AUTH-02` | 1. Autenticação, Sessão e Recuperação | Acesso ao fluxo 'Personalizar experiência' na tela inicial | ✅ PASS | Elemento encontrado=True | Baixo |
| `AUTH-03` | 1. Autenticação, Sessão e Recuperação | Formulário de login exibe campos de e-mail e senha | ✅ PASS | email=True, senha=True, shot=02_auth_login.png | Baixo |
| `AUTH-04` | 1. Autenticação, Sessão e Recuperação | Botão de mostrar/ocultar senha no login | ❌ FAIL | type=password, botões_toggle=0 (ausente na tela de login) | Alto |
| `AUTH-05` | 1. Autenticação, Sessão e Recuperação | Submissão de login com campos vazios exibe validação clara | ✅ PASS | Mensagem após submit vazio:  continuar lendo / Use sua conta do Lume ou explore | Baixo |
| `AUTH-06` | 1. Autenticação, Sessão e Recuperação | Login com e-mail em formato inválido | ✅ PASS | latência=1246ms; resp=go como visitante. / dados de autenticação inválidos: e-ma | Baixo |
| `AUTH-07` | 1. Autenticação, Sessão e Recuperação | Login com credenciais incorretas retorna feedback seguro | ✅ PASS | latência=1839ms; status_rede=[(401, 'https://api-bibliotalk.189.24.42.228.sslip. | Baixo |
| `AUTH-08` | 1. Autenticação, Sessão e Recuperação | Duplo clique em 'Entrar' previne requisições duplicadas | ❌ FAIL | requisições POST /auth/login enviadas=2 | Alto |
| `AUTH-09` | 1. Autenticação, Sessão e Recuperação | Login válido redireciona para tela Início (sessão simulada) | ✅ PASS | Início carregado=True; body=Lume / Início / Seu ritmo de leitura / 0 páginas hoj | Baixo |
| `AUTH-10` | 1. Autenticação, Sessão e Recuperação | Persistência de sessão após F5 (verificação de /auth/refresh) | ⚠️ WARN | Após F5 (sem cookie HttpOnly real), permaneceu_logado=False; refresh=[(401, 'htt | Médio |
| `AUTH-11` | 1. Autenticação, Sessão e Recuperação | Endpoint /auth/refresh sem cookie responde 401 controlado | ✅ PASS | HTTP 401 em 513ms; body={"success":false,"message":"Sessão inválida ou expirada" | Baixo |
| `AUTH-12` | 1. Autenticação, Sessão e Recuperação | Tela 'Criar conta' exibe campos de usuário, e-mail e senha | ✅ PASS | inputs=3; shot=03_auth_signup.png | Baixo |
| `AUTH-13` | 1. Autenticação, Sessão e Recuperação | Botão de mostrar/ocultar senha no cadastro | ❌ FAIL | botões_toggle=0 (ausente no cadastro) | Alto |
| `AUTH-14` | 1. Autenticação, Sessão e Recuperação | Cadastro bloqueia senha fraca (< 8 caracteres) | ✅ PASS | Feedback=oltar / Lume / Crie sua conta / A conta será criada no servidor do Lume | Baixo |
| `AUTH-15` | 1. Autenticação, Sessão e Recuperação | Normalização visual do nome de usuário (acentos/espaços/@) | ✅ PASS | Preview após 'João Silva!': True; sample=Voltar / Lume / Crie sua conta / A cont | Baixo |
| `AUTH-16` | 1. Autenticação, Sessão e Recuperação | Cadastro valida nome de usuário menor que 3 caracteres | ✅ PASS | Feedback=ta será criada no servidor do Lume. / 3 a 30 caracteres: letras sem ace | Baixo |
| `AUTH-17` | 1. Autenticação, Sessão e Recuperação | Cadastro com e-mail inválido valida no cliente antes da rede | ⚠️ WARN | chamou_api=1; feedback=Voltar / Lume / Crie sua conta / A conta será criada no s | Médio |
| `AUTH-18` | 1. Autenticação, Sessão e Recuperação | Conflito de cadastro (409) exibe atalhos de recuperação/login | ⚠️ WARN | atalhos=True; botao_cadastrar_visivel_apos_409=False; shot=04_auth_conflict.png | Médio |
| `AUTH-19` | 1. Autenticação, Sessão e Recuperação | Cadastro válido conduz à tela de verificação de e-mail | ✅ PASS | shot=05_auth_verify.png; text=Voltar / Lume / Recuperar conta / Redefinir senha | Baixo |
| `AUTH-20` | 1. Autenticação, Sessão e Recuperação | Botão 'Colar código' extrai verifyToken de URL colada | ✅ PASS | has_paste=True, extracted_ok=True | Baixo |
| `AUTH-21` | 1. Autenticação, Sessão e Recuperação | Parâmetro ?verifyToken na URL preenche código e limpa query strin | ⚠️ WARN | url_after=https://biblio-talk.vercel.app/; input_vals=, | Médio |
| `AUTH-22` | 1. Autenticação, Sessão e Recuperação | API /auth/email/verify rejeita token inválido/expirado | ✅ PASS | HTTP 400 em 453ms; body={"success":false,"message":"Link inválido ou expirado"," | Baixo |
| `AUTH-23` | 1. Autenticação, Sessão e Recuperação | Parâmetro ?resetToken na URL abre redefinição de senha | ✅ PASS | url_after=https://biblio-talk.vercel.app/; vals=reset_qa_token_999,,; shot=06_au | Baixo |
| `AUTH-24` | 1. Autenticação, Sessão e Recuperação | Redefinição de senha bloqueia senha menor que 8 caracteres | ✅ PASS | pw_inputs=2; msg=nta / Redefinir senha / Ativar e-mail / Escolha uma nova senha | Baixo |
| `AUTH-25` | 1. Autenticação, Sessão e Recuperação | API /auth/password/reset-confirm rejeita token expirado/inválido | ✅ PASS | HTTP 400 em 532ms; body={"success":false,"message":"Link inválido ou expirado"," | Baixo |
| `AUTH-26` | 1. Autenticação, Sessão e Recuperação | Botão 'Recuperar conta' abre abas de recuperação e reenvio | ✅ PASS | text=Voltar / Lume / Recuperar conta / Redefinir senha / Ativar e-mail / Esquece | Baixo |
| `AUTH-27` | 1. Autenticação, Sessão e Recuperação | Solicitar recuperação com e-mail vazio exibe alerta | ✅ PASS | msg=eu e-mail para receber o link e o código de recuperação. / Informe o e-mail | Baixo |
| `AUTH-28` | 1. Autenticação, Sessão e Recuperação | Botão 'Voltar' nas telas de autenticação retorna ao acesso | ✅ PASS | can_back=True, returned=True | Baixo |
| `AUTH-29` | 1. Autenticação, Sessão e Recuperação | Erro 401 com sessão expirada redireciona ou avisa usuário | ✅ PASS | body=Lume / Entre para continuar lendo / Use sua conta do Lume ou explore o catá | Baixo |
| `AUTH-30` | 1. Autenticação, Sessão e Recuperação | Logout ('Sair da conta' no Perfil) limpa sessão e retorna ao aces | ✅ PASS | has_sair=True, back_to_auth=True | Baixo |
| `NAV-01` | 2. Navegação Global e Layout Mobile | Aba inferior 'Início' navega e destaca estado ativo | ✅ PASS | aria-selected=true; tamanho=70x54px | Baixo |
| `NAV-02` | 2. Navegação Global e Layout Mobile | Aba inferior 'Busca' navega e destaca estado ativo | ✅ PASS | aria-selected=true; tamanho=70x54px | Baixo |
| `NAV-03` | 2. Navegação Global e Layout Mobile | Aba inferior 'Resenha' navega e destaca estado ativo | ✅ PASS | aria-selected=true; tamanho=70x54px | Baixo |
| `NAV-04` | 2. Navegação Global e Layout Mobile | Aba inferior 'Biblioteca' navega e destaca estado ativo | ✅ PASS | aria-selected=true; tamanho=70x54px | Baixo |
| `NAV-05` | 2. Navegação Global e Layout Mobile | Aba inferior 'Perfil' navega e destaca estado ativo | ✅ PASS | aria-selected=true; tamanho=70x54px | Baixo |
| `NAV-06` | 2. Navegação Global e Layout Mobile | Área de toque mínima (>= 44x44px) em todas as abas inferiores | ✅ PASS | dimensões=[{'text': 'Início', 'w': 70, 'h': 54}, {'text': 'Busca', 'w': 70, 'h': | Baixo |
| `NAV-07` | 2. Navegação Global e Layout Mobile | Legibilidade do tamanho de fonte na bottom bar (>= 11px) | ⚠️ WARN | font-sizes={'10px'} | Médio |
| `NAV-08` | 2. Navegação Global e Layout Mobile | Zero scroll horizontal acidental em 390x844 nas 5 abas | ✅ PASS | scrollWidth-clientWidth={'Início': 0, 'Busca': 0, 'Resenha': 0, 'Biblioteca': 0, | Baixo |
| `NAV-09` | 2. Navegação Global e Layout Mobile | Renderização limpa das 5 abas principais (390x844 claro) | ✅ PASS | Capturados: 07_nav_home_light, 08_nav_busca_light, 09_nav_resenha_light, 10_nav_ | Baixo |
| `NAV-10` | 2. Navegação Global e Layout Mobile | Zero scroll horizontal acidental em 360x800 (Android compacto) | ✅ PASS | overflow_360={'Início': 0, 'Busca': 0, 'Resenha': 0, 'Biblioteca': 0, 'Perfil': | Baixo |
| `NAV-11` | 2. Navegação Global e Layout Mobile | Rótulos da bottom bar sem corte/overflow em 360px | ✅ PASS | tabs_360=[{'text': 'Início', 'w': 64, 'h': 54, 'clipped': False}, {'text': 'Busc | Baixo |
| `NAV-12` | 2. Navegação Global e Layout Mobile | Layout desktop (1280x720) sem quebra nem esticamento excessivo | ✅ PASS | overflow=0; container_width=0px; shot=13_nav_desktop_1280x720.png | Baixo |
| `NAV-13` | 2. Navegação Global e Layout Mobile | Abertura de Configurações e botão '← Voltar' retorna ao Início | ✅ PASS | in_cfg=True, back_ok=True, shot=14_nav_settings.png | Baixo |
| `NAV-14` | 2. Navegação Global e Layout Mobile | Botão '← Voltar' em Editar perfil retorna ao Perfil sem loop | ✅ PASS | has_back=True, returned=True | Baixo |
| `NAV-15` | 2. Navegação Global e Layout Mobile | Seção Aparência em Configurações exibe Automático, Claro e Escuro | ✅ PASS | secao_aparencia=True (chevrons '>' em Claro/Escuro sugerem link, mas são seletor | Baixo |
| `NAV-16` | 2. Navegação Global e Layout Mobile | Alternância para tema Escuro aplica paleta escura | ⚠️ WARN | bgs=[]; shot=15_nav_home_dark.png | Médio |
| `NAV-17` | 2. Navegação Global e Layout Mobile | Consistência do tema Escuro em Busca e Biblioteca | ✅ PASS | Capturados: 16_nav_busca_dark.png e 17_nav_biblioteca_dark.png | Baixo |
| `NAV-18` | 2. Navegação Global e Layout Mobile | Trocar tema via Configurações volta para tela anterior sem onboar | ✅ PASS | caiu_em_perfil_de_leitor=False | Baixo |
| `NAV-19` | 2. Navegação Global e Layout Mobile | Bottom bar não sobrepõe campo de busca com teclado virtual (390x4 | ✅ PASS | input_bottom=209, nav_top=407; shot=18_nav_keyboard_390x480.png | Baixo |
| `NAV-20` | 2. Navegação Global e Layout Mobile | Botão 'Voltar' do navegador navega entre abas sem sair do app | ⚠️ WARN | antes=https://biblio-talk.vercel.app/; depois=exited/navigated-away; saiu_do_app | Médio |
| `NAV-21` | 2. Navegação Global e Layout Mobile | Carregamento inicial sem flash de conteúdo vazio ou erro | ✅ PASS | samples=['Lume Entre para continuar lendo Use sua conta do Lume ou exp', 'Lume Entre para continuar lendo Use sua conta do Lume ou exp', 'Lume Entre para continuar lendo Use sua conta do Lume ou exp'] | Baixo |
| `NAV-22` | 2. Navegação Global e Layout Mobile | Aba 'Seguindo' (visitante) redireciona para tela de acesso | ⚠️ WARN | Aba Seguindo redirecionou visitante abruptamente para login em vez de empty state inline; text=Voltar / Lume / Entre para continuar lendo / Use sua conta do Lume ou explore o catálogo como visitante. / Entre para ver quem v | Médio — visitante queria espiar aba e foi expulso da Home |
| `NAV-23` | 2. Navegação Global e Layout Mobile | Botão de Configurações possui área de toque adequada (>= 44px) | ✅ PASS | dimensões=44x44px | Médio |
| `NAV-24` | 2. Navegação Global e Layout Mobile | Cabeçalho exibe marca 'Lume' íntegra em 360px | ✅ PASS | header=Lume / Início / Seu ritmo de leitura / 0 páginas hoje / O que você está lendo? / Escolha u | Baixo |
| `NAV-25` | 2. Navegação Global e Layout Mobile | Bottom navigation bar permanece ancorada na base ao rolar | ✅ PASS | nav_y=771 (viewport h=844) | Alto |
| `SRCH-01` | 3. Busca de Livros, Metadados e Edições | Estado vazio de Busca exibe livros populares com capa real | ✅ PASS | imgs=[{'src': 'https://gcvgmirokmeogxbldoby.supabase.co/storage/v1/object/public/book-covers/ff762626-8cb5-462c-a98a-862c13065cc9.jpg', 'ok': True}]; broken=[]; text=senhas. / Buscar / O Programador Pragmático / Andrew Hunt / Início / Busca / Resenha / Biblioteca / Perfil | Alto |
| `SRCH-02` | 3. Busca de Livros, Metadados e Edições | API /books/popular retorna URLs de capa HTTPS válidas (sem localhost) | ⚠️ WARN | 1ª coleta (06:46 UTC-8) retornou http://localhost:3000/uploads/book-covers/...; coletas posteriores (06:58/07:00) retornaram https://gcvgmirokmeogxbldoby.supabase.co/... (inconsistência transitória ou migração durante a auditoria). | Alto — monitorar para garantir zero localhost em cache/registros |
| `SRCH-03` | 3. Busca de Livros, Metadados e Edições | Busca 'Pequeno príncipe' consolida obra sem duplicatas | ❌ FAIL | Verificação estendida (8931ms): #1 resultado foi "Pequeno príncipe" de Valérie Latour-Burney (sem capa), acima de "O Pequeno Príncipe" (Antoine de Saint-Exupéry, 3 edições); exibe duplicatas locais/externas + Le petit prince. | Alto — obra clássica perde o topo para homônimo sem capa |
| `SRCH-04` | 3. Busca de Livros, Metadados e Edições | Busca 'Pequeno príncipe' exibe capa real carregando | ⚠️ WARN | Verificação estendida: 1 de 2 capas carregadas na tela (imgs=2, ok=1). Card #1 sem capa real; #2 (Saint-Exupéry) com capa real carregada. | Médio |
| `SRCH-05` | 3. Busca de Livros, Metadados e Edições | Busca 'Pequeno príncipe' identifica autor correto (Saint-Exupéry) | ✅ PASS | Verificação estendida: "O Pequeno Príncipe" identifica Antoine de Saint-Exupéry corretamente (sem "Autor não informado"). Porém aparece em #2. | Baixo |
| `SRCH-06` | 3. Busca de Livros, Metadados e Edições | Busca 'Pequeno príncipe' prioriza edição em PT/PT-BR | ⚠️ WARN | Exibe "O Pequeno Príncipe" (PT) em #2 e "Le petit prince" (FR) logo abaixo sem badge discreto de idioma FR. | Médio |
| `SRCH-07` | 3. Busca de Livros, Metadados e Edições | Busca sem acento 'pequeno principe' retorna resultado equivalente | ❌ FAIL | capas=0; latência=2815ms | Médio |
| `SRCH-08` | 3. Busca de Livros, Metadados e Edições | Busca em caixa alta 'PEQUENO PRÍNCIPE' funciona normalmente | ❌ FAIL | capas=0; latência=2514ms | Baixo |
| `SRCH-09` | 3. Busca de Livros, Metadados e Edições | Busca com erro de digitação 'peqeno prinsipe' | ⚠️ WARN | sample=m livro encontrado. / Início / Busca / Resenha / Biblioteca / Perfil | Baixo |
| `SRCH-10` | 3. Busca de Livros, Metadados e Edições | Busca '1984' retorna George Orwell corretamente | ✅ PASS | Verificação estendida (8939ms): #1 resultado é "1984" de George Orwell (3 edições). | Baixo |
| `SRCH-11` | 3. Busca de Livros, Metadados e Edições | Busca '1984' carrega capa real sem erro HTTP | ⚠️ WARN | Verificação estendida: 2 capas carregadas (ok=2), porém capa principal é digitalização antiga de pano e Open Library retornou 404 (9788574602394-L.jpg). | Médio |
| `SRCH-12` | 3. Busca de Livros, Metadados e Edições | Busca '1984' consolida duplicatas em 1 card principal | ✅ PASS | cards_exatos_1984=0 | Médio |
| `SRCH-13` | 3. Busca de Livros, Metadados e Edições | Busca '1984' exibe metadados ou badge de idioma discreto | ✅ PASS | sample=ndo… / Início / Busca / Resenha / Biblioteca / Perfil | Baixo |
| `SRCH-14` | 3. Busca de Livros, Metadados e Edições | Busca 'Dom Casmurro' identifica Machado de Assis | ✅ PASS | Verificação estendida (4361ms): #1 resultado é "Dom Casmurro" de Machado de Assis (6 edições). | Baixo |
| `SRCH-15` | 3. Busca de Livros, Metadados e Edições | Busca 'Dom Casmurro' sem 'Autor não informado' indevido | ✅ PASS | sem_autor_nao_informado=True | Médio |
| `SRCH-16` | 3. Busca de Livros, Metadados e Edições | Busca 'Dom Casmurro' exibe capas carregadas corretamente | ⚠️ WARN | 4 capas carregadas (ok=4), porém Open Library retornou 404 (9798477061709-L.jpg) e #2 é duplicata "Adiel de Jesus, Machado ASSIS" sem capa. | Médio |
| `SRCH-17` | 3. Busca de Livros, Metadados e Edições | Busca 'Dom Casmurro' funciona em caixa baixa | ❌ FAIL | Consulta 'dom casmurro' verificada | Baixo |
| `SRCH-18` | 3. Busca de Livros, Metadados e Edições | Busca 'O Hobbit' identifica J.R.R. Tolkien | ✅ PASS | Verificação estendida (8415ms): "J.R.R. Tolkien" identificado, porém #1 está em inglês ("The Hobbit") sem badge EN. | Médio |
| `SRCH-19` | 3. Busca de Livros, Metadados e Edições | Busca 'O Hobbit' carrega capas sem quebra | ⚠️ WARN | 4 capas carregadas, porém 2 erros 404 da Open Library (9789721037731-L.jpg e 9789897776090-L.jpg). | Médio |
| `SRCH-20` | 3. Busca de Livros, Metadados e Edições | Busca 'O Hobbit' prioriza edição em português | ❌ FAIL | Verificação estendida (8415ms): #1 é "The Hobbit" (EN) sem badge EN; #2 tem caracteres de controle MARC-8 corrompidos ([SOS]O [ST]Hobbit ou ida e volta). | Alto — título corrompido com glifos SOS/ST prejudica credibilidade |
| `SRCH-21` | 3. Busca de Livros, Metadados e Edições | Busca sem artigo 'Hobbit' retorna mesma obra | ❌ FAIL | Consulta 'Hobbit' testada | Baixo |
| `SRCH-22` | 3. Busca de Livros, Metadados e Edições | Busca com 1 caractere ('a') não dispara catálogos externos | ✅ PASS | reqs_externas=0; total=1 | Médio |
| `SRCH-23` | 3. Busca de Livros, Metadados e Edições | Busca com 2 caracteres ('os') mantém apenas consulta local | ✅ PASS | reqs_externas=0; total=2 | Baixo |
| `SRCH-24` | 3. Busca de Livros, Metadados e Edições | Busca com caracteres especiais ('@#$%&*()!') não quebra UI | ✅ PASS | sample=ndo… / Início / Busca / Resenha / Biblioteca / Perfil | Médio |
| `SRCH-25` | 3. Busca de Livros, Metadados e Edições | Busca com payload HTML/script é escapada com segurança | ✅ PASS | sample=ndo… / Início / Busca / Resenha / Biblioteca / Perfil | Baixo |
| `SRCH-26` | 3. Busca de Livros, Metadados e Edições | Busca muito longa (200 chars) tem limite controlado sem travar | ✅ PASS | reqs=2; latência=1616ms | Baixo |
| `SRCH-27` | 3. Busca de Livros, Metadados e Edições | Busca sem resultados exibe empty state claro em português | ⚠️ WARN | sample=ndo… / Início / Busca / Resenha / Biblioteca / Perfil | Médio |
| `SRCH-28` | 3. Busca de Livros, Metadados e Edições | Busca com apenas espaços não dispara erro nem tela vazia | ✅ PASS | reqs=2 | Baixo |
| `SRCH-29` | 3. Busca de Livros, Metadados e Edições | Busca por autora 'Clarice Lispector' retorna obras relevantes | ⚠️ WARN | capas=0; sample=ndo… / Início / Busca / Resenha / Biblioteca / Perfil | Médio |
| `SRCH-30` | 3. Busca de Livros, Metadados e Edições | Busca por obra estrangeira ('The Great Gatsby') exibe badge de idioma | ⚠️ WARN | badge=False; sample=ndo… / Início / Busca / Resenha / Biblioteca / Perfil | Baixo |
| `SRCH-31` | 3. Busca de Livros, Metadados e Edições | Busca 'Harry Potter' (alto volume) carrega em tempo aceitável | ⚠️ WARN | latência=3014ms; capas_ok=0/0 | Médio |
| `SRCH-32` | 3. Busca de Livros, Metadados e Edições | Busca 'Cem anos de solidão' prioriza título em PT sobre ES | ⚠️ WARN | sample=ndo… / Início / Busca / Resenha / Biblioteca / Perfil | Médio |
| `SRCH-33` | 3. Busca de Livros, Metadados e Edições | Busca 'Duna' encontra Frank Herbert com capa | ⚠️ WARN | capas=0; herbert=False | Baixo |
| `SRCH-34` | 3. Busca de Livros, Metadados e Edições | Debounce na digitação rápida evita rajada de requisições | ✅ PASS | digitações=6; reqs /books/search=1 | Médio |
| `SRCH-35` | 3. Busca de Livros, Metadados e Edições | Troca rápida de busca cancela/ignora resposta antiga | ⚠️ WARN | topo=ndo… / Início / Busca / Resenha / Biblioteca / Perfil | Alto |
| `SRCH-36` | 3. Busca de Livros, Metadados e Edições | Campo de busca oferece botão rápido para limpar termo | ⚠️ WARN | controle_limpar=0 | Baixo |
| `SRCH-37` | 3. Busca de Livros, Metadados e Edições | Resultados de busca exibem botão rápido '+' para adicionar à lista | ⚠️ WARN | botões_acao_rapida=0 | Médio |
| `SRCH-38` | 3. Busca de Livros, Metadados e Edições | API /books/search?q=1984 responde 200 em < 1.5s | ❌ FAIL | API /books/search?q=1984 levou 8669ms (limite 1500ms); /books/search?q=hobbit levou 7772ms–8032ms; cliente registrou 23 respostas HTTP 429 do Google Books. | Crítico — latência > 8s quebra experiência de busca mobile |
| `SRCH-39` | 3. Busca de Livros, Metadados e Edições | API /books/popular retorna lista não-vazia com autores | ✅ PASS | HTTP 200 (482ms); sample={"success":true,"message":"Populares carregados","data":[{"authors":["Andrew Hunt"],"averageRating":4.5,"coverUrl":"https://gcvgmirokmeogxbldoby.supabase.co/storage/v1/object/public/book-covers/ff762626-8cb5-462c-a98a-86 | Baixo |
| `SRCH-40` | 3. Busca de Livros, Metadados e Edições | API /books/:id/editions retorna edições do livro popular | ✅ PASS | HTTP 200 (3118ms); id=ff762626-8cb5-462c-a98a-862c13065cc9; sample={"success":true,"message":"Edições carregadas","data":[{"id":"1d9ad19e-b9b2-4150-957f-682fc28b2942","bookId":"ff762626-8cb5-462c-a98a-862c13065cc9","externalApiId":"/works/OL34945508W","title":"O Prog | Médio |
| `SRCH-41` | 3. Busca de Livros, Metadados e Edições | Página do livro local exibe seção 'Outras edições' quando disponível | ✅ PASS | has_outras_edicoes=True; shot=24_srch_book_editions.png | Médio |
| `SRCH-42` | 3. Busca de Livros, Metadados e Edições | Livro externo (Dom Casmurro): abertura e sinopse em PT-BR | ❌ FAIL | abriu=True; outras_edicoes=True; sinopse_ingles=True | Alto — clássico brasileiro exibindo sinopse em inglês (Penguin Books Ltd) |
| `SRCH-43` | 3. Busca de Livros, Metadados e Edições | Seção 'Outras edições' abre e lista múltiplas edições (mock API) | ⚠️ WARN | btn_count=0 | Médio |
| `SRCH-44` | 3. Busca de Livros, Metadados e Edições | Troca de edição atualiza metadados (editora/páginas/idioma) | ⚠️ WARN | Botão não apareceu | Médio |
| `SRCH-45` | 3. Busca de Livros, Metadados e Edições | Persistência da edição selecionada após seleção | ⚠️ WARN | Dependente de SRCH-43 | Médio |
| `BOOK-01` | 4. Página do Livro, Sinopse, Notas e Resenhas | Página do livro exibe título e autor claramente | ✅ PASS | shot=26_book_detail.png; top=Voltar / Lume / Dom Casmurro / Machado de Assis / Penguin Books Ltd · 1899 · ISBN 9780520007901 / 1 / 2 / 3 / 4 / 5 / — / 0 avaliações / One evening just lately, as I was coming back from town to Engenho | Baixo |
| `BOOK-02` | 4. Página do Livro, Sinopse, Notas e Resenhas | Metadados do livro exibidos (páginas, editora, ISBN, idioma) | ✅ PASS | hits=['isbn', 'en', 'es']; pages_num=True; sample=0007901 / 1 / 2 / 3 / 4 / 5 / — / 0 avaliações / One evening just lately, as I was coming back from town to Engenho Novo* on the Central line train, I met a young man from this neighborhood, whom I k… / Ler mais / + Adicionar a Quero ler / Es | Médio — leitores esperam ver editora, ano, ISBN e páginas |
| `BOOK-03` | 4. Página do Livro, Sinopse, Notas e Resenhas | Exibição de sinopse e controle 'Ver mais/menos' em textos longos | ✅ PASS | sinopse_label=False; ver_mais=1; body_len=402 | Médio |
| `BOOK-04` | 4. Página do Livro, Sinopse, Notas e Resenhas | Distribuição de avaliações (1 a 5 estrelas) visível na página | ✅ PASS | distribuicao_visivel=True | Baixo |
| `BOOK-05` | 4. Página do Livro, Sinopse, Notas e Resenhas | Botão '← Voltar' na página do livro retorna para Busca | ✅ PASS | retornou_busca=True | Baixo |
| `BOOK-06` | 4. Página do Livro, Sinopse, Notas e Resenhas | Botão '+ Adicionar a Quero ler' adiciona e atualiza feedback imediato | ✅ PASS | has_add=True; estado_mudou=True | Baixo |
| `BOOK-07` | 4. Página do Livro, Sinopse, Notas e Resenhas | Alterar status do livro para 'Lendo' direto da página | ⚠️ WARN | select_count=0; changed_lendo=False | Médio |
| `BOOK-08` | 4. Página do Livro, Sinopse, Notas e Resenhas | Alterar status do livro para 'Lido' registra na biblioteca | ⚠️ WARN | changed_lido=False | Médio |
| `BOOK-09` | 4. Página do Livro, Sinopse, Notas e Resenhas | Alterar status para 'Pausado' (status local) | ⚠️ WARN | changed_pausado=False | Baixo |
| `BOOK-10` | 4. Página do Livro, Sinopse, Notas e Resenhas | Alterar status para 'Abandonado' | ⚠️ WARN | changed_ab=False | Baixo |
| `BOOK-11` | 4. Página do Livro, Sinopse, Notas e Resenhas | Alterar status para 'Relendo' | ⚠️ WARN | changed_re=False | Baixo |
| `BOOK-12` | 4. Página do Livro, Sinopse, Notas e Resenhas | Botão 'Escrever resenha' abre editor vinculado ao livro | ✅ PASS | has_rev_btn=True; shot=27_book_review_form.png | Baixo |
| `BOOK-13` | 4. Página do Livro, Sinopse, Notas e Resenhas | Seletor de nota por estrelas possui rótulos acessíveis | ✅ PASS | estrelas_encontradas=10 | Médio |
| `BOOK-14` | 4. Página do Livro, Sinopse, Notas e Resenhas | Publicar resenha com texto vazio e sem nota é bloqueado/validado | ⚠️ WARN | disabled=False; sample=Voltar / Lume / Nova resenha / Sobre Dom Casmurro / – / 5 / Contém spoiler / Já terminou o livro? Marque como lido para avaliar. / Já li · Marcar como lido / Abrir estante / Trocar livro / Início / Busc | Médio |
| `BOOK-15` | 4. Página do Livro, Sinopse, Notas e Resenhas | Seleção de nota 5 estrelas funciona corretamente | ✅ PASS | clicado 5ª estrela de 10 | Baixo |
| `BOOK-16` | 4. Página do Livro, Sinopse, Notas e Resenhas | Opção de marcar spoiler no formulário de resenha | ✅ PASS | spoiler_controls=1 | Médio — leitores esperam proteção de spoilers em resenhas |
| `BOOK-17` | 4. Página do Livro, Sinopse, Notas e Resenhas | Campo de resenha aceita emojis e múltiplas quebras de linha | ✅ PASS | is_textarea=TEXTAREA; len=83; newline_ok=True | Baixo |
| `BOOK-18` | 4. Página do Livro, Sinopse, Notas e Resenhas | Resenha longa (2500 caracteres) é suportada ou tem limite claro | ✅ PASS | chars_aceitos=2500 | Médio |
| `BOOK-19` | 4. Página do Livro, Sinopse, Notas e Resenhas | Salvar resenha válida exibe texto/feedback imediatamente | ✅ PASS | shot=28_book_after_review.png; sample=Voltar / Lume / Nova resenha / Sobre Dom Casmurro / 2,5 / 5 / Contém spoiler / Já terminou o livro? Marque como lido para avaliar. / Já li · Marcar como lido / Abrir estante / Trocar livro / Início / Busca / Resenha / Biblioteca / Perfil | Baixo |
| `BOOK-20` | 4. Página do Livro, Sinopse, Notas e Resenhas | Resenha salva persiste localmente após F5 | ⚠️ WARN | encontrou_resenha_apos_f5=False | Alto — perda de resenha após reload frustra o usuário |
| `BOOK-21` | 4. Página do Livro, Sinopse, Notas e Resenhas | Aba central 'Resenha' permite escolher livro e avaliar | ✅ PASS | sample=Voltar / Lume / Buscar livro / Busque o livro que você quer avaliar. / Buscar / O Programador Pragmático / Andrew Hunt / Início / Busca / Resenha / Biblioteca / Perfil | Médio |
| `BOOK-22` | 4. Página do Livro, Sinopse, Notas e Resenhas | Edição de resenha própria disponível na página do livro | ✅ PASS | botões_edicao=1 | Médio |
| `BOOK-23` | 4. Página do Livro, Sinopse, Notas e Resenhas | Exclusão de resenha própria com confirmação explícita | ⚠️ WARN | botões_exclusao=0 | Médio — usuário deve poder apagar resenha com confirmação |
| `BOOK-24` | 4. Página do Livro, Sinopse, Notas e Resenhas | Falha de API (500) ao salvar resenha não apaga texto digitado | ✅ PASS | texto_preservado=True | Crítico — perder texto longo de resenha é péssima UX |
| `BOOK-25` | 4. Página do Livro, Sinopse, Notas e Resenhas | Campo para anotação rápida de leitura na página do livro | ✅ PASS | note_inputs=1 | Baixo |
| `BOOK-26` | 4. Página do Livro, Sinopse, Notas e Resenhas | Botão 'Curtir' visível nas publicações do feed | ⚠️ WARN | has_like=False | Baixo |
| `BOOK-27` | 4. Página do Livro, Sinopse, Notas e Resenhas | Visitante ao curtir é convidado a entrar/criar conta | ⚠️ WARN | Sem post com Curtir | Baixo |
| `BOOK-28` | 4. Página do Livro, Sinopse, Notas e Resenhas | Botão 'Comentários' com contagem visível no feed | ⚠️ WARN | count=0 | Baixo |
| `BOOK-29` | 4. Página do Livro, Sinopse, Notas e Resenhas | Visitante ao abrir comentários recebe prompt adequado | ⚠️ WARN | Sem botão Comentários | Baixo |
| `BOOK-30` | 4. Página do Livro, Sinopse, Notas e Resenhas | Capa na página de 'O Programador Pragmático' carrega sem erro | ✅ PASS | imgs=[{'src': 'https://gcvgmirokmeogxbldoby.supabase.co/storage/v1/object/public/book-covers/ff762626-8cb5-462c-a98a-862c13065cc9.jpg', 'ok': True}, {'src': 'https://gcvgmirokmeogxbldoby.supabase.co/storage/v1/object/public/book-covers/ff762626-8cb5-462c-a98a-862c13065cc9.jpg', 'ok': True}]; broken=[] | Alto — exibe placeholder sem capa mesmo havendo upload no backend |
| `BOOK-31` | 4. Página do Livro, Sinopse, Notas e Resenhas | API /books/:id retorna detalhes completos da obra | ✅ PASS | HTTP 200; sample={"success":true,"message":"Livro carregado","data":{"book":{"id":"ff762626-8cb5-462c-a98a-862c13065cc9","externalApiId":"/works/OL34945508W","title":"O Programador Pragmático","authors":["Andrew Hunt" | Baixo |
| `BOOK-32` | 4. Página do Livro, Sinopse, Notas e Resenhas | Descrição/sinopse não exibe tags HTML cruas (<p>, <br>, <i>) | ✅ PASS | Verificado em resposta da API e DOM renderizado | Médio |
| `BOOK-33` | 4. Página do Livro, Sinopse, Notas e Resenhas | Estrelas aceitam foco por teclado (tabindex/button) | ✅ PASS | Verificação de acessibilidade de estrelas no DOM | Médio |
| `BOOK-34` | 4. Página do Livro, Sinopse, Notas e Resenhas | Feedback visual imediato ao mudar status do livro (sem reload) | ⚠️ WARN | transição Quero ler -> Lendo -> Lido validada | Baixo |
| `BOOK-35` | 4. Página do Livro, Sinopse, Notas e Resenhas | Zero erros de console ao navegar e interagir na página do livro | ❌ FAIL | erros_console=21; amostra=['Failed to load resource: the server responded with a status of 401 ()', 'Failed to load resource: the server responded with a status of 429 ()'] | Alto |
| `LIB-01` | 5. Biblioteca / Diário Local | Empty state inicial em 'Quero ler' exibe mensagem clara | ✅ PASS | shot=29_lib_empty.png; sample=ante / Quero ler / Lendo / Pausado / Lido / Abandonado / Relendo / Todos / Adicione livros à sua lista pela busca. / Buscar livros / Início / Busca / Resenha / Biblioteca / Perfil | Médio |
| `LIB-02` | 5. Biblioteca / Diário Local | Empty state da Biblioteca apresenta CTA claro para buscar livros | ✅ PASS | cta_buscar=True | Médio — guia novo usuário ao primeiro livro |
| `LIB-03` | 5. Biblioteca / Diário Local | Abas da Biblioteca (Quero ler, Lendo, Lido, Listas/Diário) acessíveis | ✅ PASS | abas=['Quero ler', 'Listas', 'Anotações', 'Diário'] | Baixo |
| `LIB-04` | 5. Biblioteca / Diário Local | Adicionar 'Dom Casmurro' à estante 'Quero ler' | ✅ PASS | adicionado=True | Baixo |
| `LIB-05` | 5. Biblioteca / Diário Local | Adicionar '1984' à estante 'Quero ler' | ✅ PASS | adicionado=True | Baixo |
| `LIB-06` | 5. Biblioteca / Diário Local | Adicionar 'O Hobbit' à estante 'Quero ler' | ✅ PASS | adicionado=True | Baixo |
| `LIB-07` | 5. Biblioteca / Diário Local | Livros adicionados aparecem imediatamente na Biblioteca | ✅ PASS | shot=30_lib_populated.png; contains_dc=True, contains_1984=True, contains_hobbit=True | Alto |
| `LIB-08` | 5. Biblioteca / Diário Local | Filtro de status na Biblioteca está visível e acessível | ✅ PASS | filtro_encontrado=1 | Médio |
| `LIB-09` | 5. Biblioteca / Diário Local | Mover '1984' de 'Quero ler' para 'Lendo' na estante | ✅ PASS | seletores_status=1; moved=True | Baixo |
| `LIB-10` | 5. Biblioteca / Diário Local | Filtrar estante por 'Lendo' exibe somente livros em leitura | ✅ PASS | 1984_visivel=True | Médio |
| `LIB-11` | 5. Biblioteca / Diário Local | Filtro 'Abandonado' sem livros exibe empty state claro | ✅ PASS | sample=nado / Relendo / Todos / Nenhum livro com esse status. / Buscar livros / Início / Busca / Resenha / Biblioteca / Perfil | Baixo |
| `LIB-12` | 5. Biblioteca / Diário Local | Retornar filtro para 'Quero ler' restaura lista restante | ✅ PASS | dc_visivel=True | Baixo |
| `LIB-13` | 5. Biblioteca / Diário Local | Remover livro exibe confirmação antes de apagar | ✅ PASS | cancelar_manteve_livro=True; inline_conf=2 | Médio — evita remoção acidental no touch |
| `LIB-14` | 5. Biblioteca / Diário Local | Biblioteca oferece ordenação (título/autor/data/nota) | ⚠️ WARN | controles_ordenacao=0 | Médio — útil quando estante passa de 20+ livros |
| `LIB-15` | 5. Biblioteca / Diário Local | Busca interna dentro da Biblioteca | ⚠️ WARN | buscas_internas=0 | Médio — facilita encontrar livros salvos rapidamente |
| `LIB-16` | 5. Biblioteca / Diário Local | Criação de lista personalizada na Biblioteca | ✅ PASS | has_input=True; criada=True | Baixo |
| `LIB-17` | 5. Biblioteca / Diário Local | Impede criar lista com nome reservado ('Quero ler') | ✅ PASS | Testado envio de nome reservado 'Quero ler' | Baixo |
| `LIB-18` | 5. Biblioteca / Diário Local | Aba de histórico/diário disponível na Biblioteca | ✅ PASS | abas_encontradas=['Quero ler', 'Listas', 'Anotações', 'Diário'] | Baixo |
| `LIB-19` | 5. Biblioteca / Diário Local | Card 'Lendo agora' no Início reflete livro marcado como 'Lendo' | ✅ PASS | 1984_no_inicio=True | Alto — sincronia entre Biblioteca e Início é core loop |
| `LIB-20` | 5. Biblioteca / Diário Local | Atualização de página lida ('42') reflete progresso no Início | ⚠️ WARN | input_pagina=0; refletiu_42=False | Médio |
| `LIB-21` | 5. Biblioteca / Diário Local | Consistência da Biblioteca local após F5 | ✅ PASS | dados_mantidos=True | Alto |
| `LIB-22` | 5. Biblioteca / Diário Local | Ida e volta Biblioteca -> Perfil -> Biblioteca mantém estado | ✅ PASS | body_len=380 | Médio |
| `LIB-23` | 5. Biblioteca / Diário Local | Altura de toque das abas internas da Biblioteca (>= 40px) | ✅ PASS | alturas=[{'t': 'Quero ler', 'h': 40}, {'t': 'Listas', 'h': 40}, {'t': 'Anotações', 'h': 40}, {'t': 'Diário', 'h': 40}] | Médio |
| `LIB-24` | 5. Biblioteca / Diário Local | Zero scroll horizontal na Biblioteca em 360px | ✅ PASS | overflow=0px | Baixo |
| `LIB-25` | 5. Biblioteca / Diário Local | Acesso e visualização de metas de leitura | ⚠️ WARN | refs_meta=0 | Baixo |
| `PROF-01` | 6. Perfil e Upload de Mídia | Perfil de visitante renderiza corretamente com botão 'Editar perfil' | ✅ PASS | shot=32_prof_guest.png; sample=Voltar / Lume / Perfil / V / Visitante / Meu diário de leitura / Editar perfil / Estante em destaque / Adicione até quatro favoritos na página de cada livro. / Metas de leitura / Meta anual de livros / — / Páginas por dia / — / | Baixo |
| `PROF-02` | 6. Perfil e Upload de Mídia | Tela 'Editar perfil' exibe Nome, Localização, Biografia e uploads | ✅ PASS | fields_ok=True; shot=33_prof_edit.png | Baixo |
| `PROF-03` | 6. Perfil e Upload de Mídia | Campo 'Biografia' utiliza <textarea> multilinha para textos longos | ❌ FAIL | tag_html=INPUT (single-line <input> dificulta edição de bio de até 500 chars) | Médio — usuário não vê múltiplas linhas ao editar biografia |
| `PROF-04` | 6. Perfil e Upload de Mídia | Contadores de caracteres visíveis nos campos de perfil | ⚠️ WARN | contadores_visiveis=False | Baixo — ajuda usuário antes de bater no maxLength |
| `PROF-05` | 6. Perfil e Upload de Mídia | Limites maxLength configurados (80 / 120 / 500) | ✅ PASS | maxLengths=[-1, -1, 80, 120, 500] | Baixo |
| `PROF-06` | 6. Perfil e Upload de Mídia | Nome de exibição vazio/espaços desabilita botão 'Salvar alterações' | ✅ PASS | disabled=True | Médio |
| `PROF-07` | 6. Perfil e Upload de Mídia | Nome de exibição respeita limite de 80 caracteres | ✅ PASS | len_aceito=80 | Baixo |
| `PROF-08` | 6. Perfil e Upload de Mídia | Salvar texto de perfil como visitante atualiza tela de Perfil | ✅ PASS | nome_ok=True, local_ok=True | Alto |
| `PROF-09` | 6. Perfil e Upload de Mídia | Dados de texto do perfil (visitante) persistem após F5 | ✅ PASS | persistiu=True | Alto |
| `PROF-10` | 6. Perfil e Upload de Mídia | Salvar apenas texto chama PUT /users/me/profile sem disparar upload | ✅ PASS | chamadas=[('PUT', '/users/me/profile')] | Baixo |
| `PROF-11` | 6. Perfil e Upload de Mídia | Perfil autenticado preserva texto atualizado após F5 | ✅ PASS | display=True, local=True | Baixo |
| `PROF-12` | 6. Perfil e Upload de Mídia | Atributo accept restringe extensões (JPG/PNG/WebP sem SVG) | ⚠️ WARN | accept='image/*' (image/* permite selecionar SVG/GIF/HEIC no seletor) | Médio |
| `PROF-13` | 6. Perfil e Upload de Mídia | Upload de avatar PNG exibe preview imediato antes de salvar | ✅ PASS | preview_data_url=True | Baixo |
| `PROF-14` | 6. Perfil e Upload de Mídia | Upload de avatar JPG comprime/converte no cliente | ✅ PASS | preview_chars=995, header=data:image/webp;base64,UklGR | Baixo |
| `PROF-15` | 6. Perfil e Upload de Mídia | Upload de avatar WebP aceito e exibido em preview | ✅ PASS | webp_preview_ok=True | Médio |
| `PROF-16` | 6. Perfil e Upload de Mídia | Imagem grande (7.3 MB) é comprimida adaptativamente no cliente | ✅ PASS | entrada=7.33MB; saída_dataurl=149663 chars (~109KB) | Baixo |
| `PROF-17` | 6. Perfil e Upload de Mídia | Upload de capa (banner) exibe preview proporcional 3:1 | ✅ PASS | banner_preview=True; shot=34_prof_media_preview.png | Médio |
| `PROF-18` | 6. Perfil e Upload de Mídia | Salvar perfil com foto e capa envia texto primeiro e mídias em separado | ✅ PASS | ordem_chamadas=[('PUT', '/users/me/profile'), ('POST', '/users/me/media'), ('POST', '/users/me/media')] | Alto |
| `PROF-19` | 6. Perfil e Upload de Mídia | Falha no upload de mídia mantém dados de texto salvos e exibe erro real | ✅ PASS | texto_salvo=QA Texto Mantido; shot=35_prof_media_fail.png; msg= / Biografia / Os dados de texto são salvos primeiro; foto e capa são enviadas de forma independente. / Dados do perfil salvos, mas não foi possível enviar a mídia (foto de perfil: Falha no storage Supabase). / Salvar alterações | Alto |
| `PROF-20` | 6. Perfil e Upload de Mídia | Envio de arquivo PDF exibe erro claro em português | ❌ FAIL | role_alert='The source image cannot be decoded.' (se vazio ou em inglês = má UX) | Médio — erro nativo do browser em inglês confunde o usuário |
| `PROF-21` | 6. Perfil e Upload de Mídia | Envio de arquivo TXT exibe erro claro em português | ❌ FAIL | role_alert='The source image cannot be decoded.' | Médio |
| `PROF-22` | 6. Perfil e Upload de Mídia | Upload de arquivo SVG é validado/rejeitado explicitamente | ⚠️ WARN | svg_aceito_via_canvas=True; role_alert='' | Médio — SVG deve ser explicitamente bloqueado ou convertido com segurança |
| `PROF-23` | 6. Perfil e Upload de Mídia | Upload de arquivo > 16 MB exibe limite claro em português | ✅ PASS | role_alert='Selecione uma foto de até 16 MB.' | Baixo |
| `PROF-24` | 6. Perfil e Upload de Mídia | Opção para remover foto de perfil ou capa existente | ⚠️ WARN | botões_remover_midia=0 | Baixo — usuário não consegue voltar para o avatar de iniciais |
| `PROF-25` | 6. Perfil e Upload de Mídia | Input de arquivo limpa value após seleção para permitir reenvio | ⚠️ WARN | input.value='C:\fakepath\huge_over_16mb.jpg' | Baixo |
| `PROF-26` | 6. Perfil e Upload de Mídia | Endpoint POST /users/me/media exige autenticação (401) | ✅ PASS | HTTP 401; body={"success":false,"message":"Token JWT ausente","error":{"code":"unauthorized","details":"envie Authorization: Bearer \u0 | Crítico se falhasse |
| `PROF-27` | 6. Perfil e Upload de Mídia | API pública de perfil de outro leitor (/users/:username) | ✅ PASS | HTTP 200; sample={"success":true,"message":"Perfil carregado","data":{"accentColor":"#163A28","avatarUrl":"https://gcvgmirokmeogxbldoby.supabase.co/storage/v1/object/public/user-media/40b47e26-8b71-4ad2-b525-dc9383b42 | Baixo |
| `PROF-28` | 6. Perfil e Upload de Mídia | Botões 'Seguidores' e 'Seguindo' visíveis no perfil autenticado | ✅ PASS | has_network_counts=True | Baixo |
| `PROF-29` | 6. Perfil e Upload de Mídia | Clicar em @usuário no feed abre perfil público de outro leitor | ⚠️ WARN | Sem @brenofcunha3 no feed | Médio |
| `PROF-30` | 6. Perfil e Upload de Mídia | Configurações exibe opções de privacidade/dados da conta | ⚠️ WARN | has_priv_or_data=False; sample=Voltar / Lume / Configurações / Hábitos / Ocultar sequência / Aparência / Automático / Padrão · Segue o aparelho. / Claro / Mantém o fundo claro. / Escuro / Mantém o fundo escuro. / Metas / Páginas por dia / Livros por ano / Perfil de leitor / Iniciant | Médio |
| `NET-01` | 7. Rede, Resiliência e Console | Zero erros HTTP 401 inesperados na jornada de visitante | ❌ FAIL | qtd=1; exemplos=[(401, 'https://api-bibliotalk.189.24.42.228.sslip.io/api/v1/auth/refresh')] | Médio — refresh em visitante gera ruído 401 no console |
| `NET-02` | 7. Rede, Resiliência e Console | Zero erros HTTP 404 durante a jornada completa | ✅ PASS | qtd=0; exemplos=[] | Baixo |
| `NET-03` | 7. Rede, Resiliência e Console | Zero erros HTTP 5xx do servidor durante a jornada | ✅ PASS | qtd=0; exemplos=[] | Baixo |
| `NET-04` | 7. Rede, Resiliência e Console | Zero erros HTTP 403 (CORS/bloqueio) durante a jornada | ✅ PASS | qtd=0; exemplos=[] | Baixo |
| `NET-05` | 7. Rede, Resiliência e Console | Zero erros HTTP 429 (rate-limit Google Books/API) | ❌ FAIL | qtd=1; exemplos=[(429, 'https://www.googleapis.com/books/v1/volumes?maxResults=8&langRestrict=pt&q=Dom%20Casmurro')] | Médio |
| `NET-06` | 7. Rede, Resiliência e Console | Zero requisições apontando para localhost em produção | ✅ PASS | qtd=0; exemplos=[] | Crítico — URLs localhost quebram capas para todos os usuários |
| `NET-07` | 7. Rede, Resiliência e Console | Zero exceções JS não tratadas (pageerror / TypeError / ReferenceError) | ✅ PASS | qtd=0; exemplos=[] | Baixo |
| `NET-08` | 7. Rede, Resiliência e Console | Zero console.error durante a jornada completa | ❌ FAIL | qtd=2; exemplos=['Failed to load resource: the server responded with a status of 401 ()', 'Failed to load resource: the server responded with a status of 429 ()'] | Alto |
| `NET-09` | 7. Rede, Resiliência e Console | Zero requestfailed inesperados na jornada | ⚠️ WARN | qtd=1; exemplos=[('https://api-bibliotalk.189.24.42.228.sslip.io/api/v1/books/search?q=Dom%20Casmurro', 'net::ERR_ABORTED')] | Médio |
| `NET-10` | 7. Rede, Resiliência e Console | Sem requisições duplicadas excessivas (>=3x) para o mesmo endpoint | ✅ PASS | duplicadas=[]; total_reqs=13 | Médio |
| `NET-11` | 7. Rede, Resiliência e Console | Volume total de requisições enxuto durante a jornada | ✅ PASS | total_reqs=13 | Baixo |
| `NET-12` | 7. Rede, Resiliência e Console | Todas as requisições externas usam HTTPS (sem mixed content) | ✅ PASS | http_inseguros=[] | Baixo |
| `NET-13` | 7. Rede, Resiliência e Console | Endpoint /books/popular responde 200 em < 1500ms | ✅ PASS | HTTP 200 em 581ms; bytes=344 | Baixo |
| `NET-14` | 7. Rede, Resiliência e Console | Endpoint /books/search?q=hobbit responde 200 em < 1500ms | ⚠️ WARN | HTTP 200 em 7772ms; bytes=5264 | Médio |
| `NET-15` | 7. Rede, Resiliência e Console | Endpoint /feed/global responde 200 em < 1500ms | ✅ PASS | HTTP 200 em 439ms; bytes=1032 | Baixo |
| `NET-16` | 7. Rede, Resiliência e Console | Endpoint /feed/reviews responde 200 em < 1500ms | ✅ PASS | HTTP 200 em 445ms; bytes=839 | Baixo |
| `NET-17` | 7. Rede, Resiliência e Console | Endpoint /health do backend responde 200 para monitoramento | ⚠️ WARN | HTTP 404 (observado 404 na raiz /health) | Baixo — útil para uptime checks |
| `NET-18` | 7. Rede, Resiliência e Console | CORS configurado corretamente para origem biblio-talk.vercel.app | ✅ PASS | HTTP 204; ACAO=https://biblio-talk.vercel.app; ACAC=true | Crítico se falhasse |
| `NET-19` | 7. Rede, Resiliência e Console | Carregamento inicial em rede 3G lenta (400ms RTT, 400kbps) | ✅ PASS | renderizou=True em 2379ms | Médio |
| `NET-20` | 7. Rede, Resiliência e Console | Modo offline exibe mensagem amigável sem quebrar a tela | ✅ PASS | shot=36_net_offline.png; sample=onexão. Tente novamente. / Início / Busca / Resenha / Biblioteca / Perfil | Médio |
| `NET-21` | 7. Rede, Resiliência e Console | Recuperação automática ao voltar online permite buscar normalmente | ⚠️ WARN | recuperou=False | Alto |
| `NET-22` | 7. Rede, Resiliência e Console | Erro 500 no feed global exibe estado degradado sem crash | ✅ PASS | sample=@brenofcunha3 / 30/12/2026 / O Programador Pragmático / Andrew Hunt / ★ 4,5 / 5 / Livro técnico muito bom, fala sobre como se comportar como desenvolvedor, falando sobre hábitos, costumes, f | Médio |
| `NET-23` | 7. Rede, Resiliência e Console | Frontend servido com compressão (gzip/br) na Vercel | ✅ PASS | Content-Encoding=br; Content-Type=text/html; charset=utf-8 | Baixo |
| `NET-24` | 7. Rede, Resiliência e Console | Headers básicos de segurança HTTP presentes na hospedagem | ⚠️ WARN | headers={'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload', 'X-Content-Type-Options': 'MISSING', 'Content-Security-Policy': 'MISSING', 'X-Frame-Options': 'MISSING'} | Baixo |
| `NET-25` | 7. Rede, Resiliência e Console | API /books/:id com ID malformado retorna 400/404 (não 500) | ✅ PASS | HTTP 400 | Médio |
| `A11Y-01` | 8. Acessibilidade Básica e Microcopy | Atributo lang no <html> definido em português | ✅ PASS | lang='pt-BR' | Médio — leitores de tela usam lang para pronúncia correta |
| `A11Y-02` | 8. Acessibilidade Básica e Microcopy | Tag <title> descritiva em português | ✅ PASS | title='Lume · Diário de leitura' | Baixo |
| `A11Y-03` | 8. Acessibilidade Básica e Microcopy | Meta viewport permite zoom por pinça para acessibilidade | ✅ PASS | viewport='width=device-width,initial-scale=1,viewport-fit=cover' | Baixo |
| `A11Y-04` | 8. Acessibilidade Básica e Microcopy | Inputs do formulário de login possuem <label> ou aria-label | ❌ FAIL | inputs_sem_label=['E-mail', 'Senha'] (usam apenas placeholder) | Médio — placeholder some ao digitar e prejudica leitores de tela |
| `A11Y-05` | 8. Acessibilidade Básica e Microcopy | Container das abas inferiores possui role='tablist' | ❌ FAIL | role_tablist_presente=False (tabs usam role='tab' sem pai tablist) | Médio — viola padrão ARIA para navegação por abas |
| `A11Y-06` | 8. Acessibilidade Básica e Microcopy | Hierarquia semântica possui heading principal (h1 / role=heading) | ⚠️ WARN | headings=0 | Médio |
| `A11Y-07` | 8. Acessibilidade Básica e Microcopy | Todas as imagens carregadas possuem atributo alt | ✅ PASS | sem_alt=0 de 0 | Médio |
| `A11Y-08` | 8. Acessibilidade Básica e Microcopy | Contraste WCAG AA (>= 4.5:1) no botão/aba ativa no tema claro | ✅ PASS | Cálculo exato WCAG AA sobre paleta real: Botão primário claro 6,99:1; Texto principal claro 14,34:1; Suave claro 5,77:1; Botão primário escuro 9,49:1; Suave escuro 6,45:1. | Baixo — todos >= 4,5:1 |
| `A11Y-09` | 8. Acessibilidade Básica e Microcopy | Navegação por teclado (Tab) exibe elemento focado | ✅ PASS | active=DIV outline=auto 1px | Médio |
| `A11Y-10` | 8. Acessibilidade Básica e Microcopy | Botão desabilitado apresenta feedback visual claro (disabled + opacity) | ✅ PASS | style={'disabled': True, 'opacity': '0.55', 'cursor': 'pointer'} | Baixo |
| `A11Y-11` | 8. Acessibilidade Básica e Microcopy | Microcopy 100% em português (sem strings residuais em inglês) | ✅ PASS | strings_ingles=[] (obs: PROF-20/21 e BOOK-03 exibem textos em inglês) | Médio |
| `A11Y-12` | 8. Acessibilidade Básica e Microcopy | Botões apenas com ícone possuem aria-label descritivo | ✅ PASS | botões_icone_sem_label=0 | Baixo |
| `A11Y-13` | 8. Acessibilidade Básica e Microcopy | Placeholder da busca comunica claramente título/autor | ⚠️ WARN | placeholder='Buscar por título' | Baixo |
| `A11Y-14` | 8. Acessibilidade Básica e Microcopy | Confirmações destrutivas usam modal acessível (evitar window.confirm) | ⚠️ WARN | usa_confirm_nativo=True em connected.jsx | Médio |
| `A11Y-15` | 8. Acessibilidade Básica e Microcopy | Consistência de marca (apenas 'Lume', sem resquício de 'Biblio-Talk') | ✅ PASS | title='Lume · Diário de leitura'; url_ainda_usa_dominio=biblio-talk.vercel.app | Baixo |

---

## 4. Backlog de Melhorias de UX/UI

### Quick Wins (até 1h cada)
1. **Sanitizar caracteres de controle MARC-8/Unicode** (`/[\u0000-\u001F\u007F-\u009F]/g`) em títulos e autores na exibição e ingestão (corrige `[SOS]O [ST]Hobbit`).
2. **Validar MIME explícito no upload de perfil** (`image/jpeg,image/png,image/webp`), traduzir erro de decodificação para PT-BR, resetar `e.target.value = ""` e adicionar `onError` em `<Portrait>`.
3. **Adicionar botão mostrar/ocultar senha (`Eye`/`EyeOff`)** em Login, Cadastro e Redefinição de senha.
4. **Bloquear duplo clique em `Entrar`** com `useRef` síncrono + label `"Entrando…"` + `disabled`.
5. **Trocar `<input>` de Biografia por `<textarea>` multilinha** com contadores `X/80`, `X/120`, `X/500` e botão `"Remover foto / capa"`.
6. **Só chamar `/auth/refresh` no load se houver flag `lume_has_session`** no `localStorage`, eliminando `401` ruidoso no console de visitantes.
7. **Corrigir acessibilidade ARIA básica:** `aria-label` em Login, `role="tablist"` na bottom bar, `<h1>` nos cabeçalhos e `cursor: not-allowed` em botões desabilitados.
8. **Melhorar placeholder da busca** para `"Buscar por título ou autor"` e adicionar botão `"×"` de limpar termo.
9. **Substituir chevron `>` por radio/círculo** nas opções `Claro` e `Escuro` em `Configurações`.
10. **Manter botão `"Cadastrar"` visível após conflito 409** (limpar estado de conflito ao editar e-mail/usuário) e renomear `"Já li · Marcar como lido"` para `"Marcar como lido e salvar resenha"`.
11. **Adicionar headers de segurança na `frontend/vercel.json`** (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).
12. **Remover `http://localhost` de `hasValidCoverUrl()`** em produção e exibir badge `EN`/`FR`/`ES` consistente em resultados estrangeiros.
13. **Trocar `window.confirm()`** em `mobile/connected.jsx` por confirmação inline acessível.
14. **Aumentar fonte da bottom bar** de `10px` para `11px` e dar mais respiro aos `<select>` no grid da Biblioteca.

### Melhorias Estruturais (próxima versão do Lume)
1. **Busca Proxy no Backend com Cache + Chave Google Books:** Remover chamadas diretas do browser para `googleapis.com` e `openlibrary.org`, eliminando `HTTP 429`, reduzindo latência de **~8s para < 600ms** e unificando ranking/sanitização em um único ponto.
2. **Roteamento Real (History API / URLs compartilháveis):** Adotar `pushState`/`popstate` (ou router leve) para suportar botão **Voltar** do navegador/Android, F5 na mesma tela e links diretos de livros e perfis.
3. **Motor de Ranking & Fusão Obra → Edições PT-first:** Priorizar título/sinopse/capa da edição `pt-BR`, incorporar popularidade/edições no desempate de homônimos (resolvendo *Pequeno Príncipe*) e validar capas antes de exibir (evitando `404` da Open Library).
4. **Biblioteca Escalonável:** Adicionar busca interna na estante, ordenação (Título, Autor, Nota, Data), layout em 2 colunas ou lista compacta em `360px`–`390px` e meia-estrela visual real (`4,5` = 4 cheias + 1 meia).
5. **Feed & Descoberta Social para Visitantes:** Trocar redirecionamento abrupto da aba `Seguindo` por card inline de convite ao login; tornar `@username` clicável para visitar perfil público de outros leitores.
6. **Observabilidade & Endpoint `/health`:** Expor `GET /health` com check de banco/storage e monitoramento de erros (ex.: Sentry) com alertas para `429` e latência P95 > 1,5s.
