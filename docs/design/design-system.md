# Sistema visual do Lume

Os [tokens](tokens.json) reproduzem a referência React BiblioTalkApp.jsx. São uma transcrição da amostra visual, sem sincronização automática com o Figma. A paleta alternativa da seção 10 da especificação continua em avaliação.

| Papel | Claro | Escuro |
|---|---|---|
| Fundo | #ECE9DF | #111714 |
| Cartão | #F4F2E9 | #1A2420 |
| Texto | #17211C | #F1EFE6 |
| Texto secundário | #56635C | #A9B8AF |
| Divisor | #D9DDD3 | #33433B |
| Ação principal | #2D5A4C | #8FC7A9 |
| Texto sobre ação | #F4F2E9 | #111714 |

Use #E8C36A nas estrelas, com a nota também em texto de alto contraste. Reserve Fraunces 600 para marca e títulos, com Georgia e serif como alternativas. Para controles e descrições, use a família sem serifa da interface.

## Medidas de referência em pixels

- Personalização em 390 × 844, margem lateral de 24, área útil de 342. Adapte a largura em telas menores. Permita rolagem com teclado aberto.
- Cartões de escolha com cantos de 20 e botão principal de 52 de altura. O cartão inteiro deve aceitar toque. Use grupo de rádio para tema e caixas de seleção para livros já lidos.
- Barra móvel de referência com 362 × 70 e ícones vetoriais de 24. Centralize ícone e legenda juntos em cada uma das cinco colunas. Reserve espaço inferior para a barra e a área segura.
- Em desktop, fixe a navegação à esquerda e desconte sua largura do conteúdo. Em telas estreitas, esconda a lateral e mantenha uma única barra móvel.

## Componentes e estados

Use coração alternável com estado pressionado, balão para comentar e engrenagem para configurações. Nomeie ações para leitores de tela, mantenha foco visível e ofereça alvos de pelo menos 44 × 44. Mostre erro e permita tentar novamente preservando o texto. Valide contraste em ambos os temas, principalmente nas estrelas e bordas de seleção.
