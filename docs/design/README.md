# Lume · Guia de implementação

O Lume é um diário de leitura com recursos sociais opcionais. Esta entrega documenta o comportamento esperado para revisão. Não altera a interface React, a API Go ou o banco.

1. [Abrir o protótipo e localizar as telas](figma.md)
2. [Revisar navegação e testar os fluxos](fluxos-navegacao.md)
3. [Conferir cores, tipografia e componentes](design-system.md) e [valores JSON](tokens.json)
4. [Consultar regras, diagnóstico técnico e critérios de aceite](regras-de-negocio.md)

## Por onde começar

| Frente | Primeira entrega verificável |
|---|---|
| Interface | Aplicar os temas no componente raiz, abrir o cadastro e mudar a aparência sem perder os campos. |
| Produto | Confirmar as decisões pendentes na seção 13 das regras, sobretudo voto vigente e privacidade. |
| API | Cobrir permissões e voto único com testes antes de liberar consultas públicas. |
| Integração | Registrar uma releitura, editar a primeira resenha e verificar o diário e a média pública. |

O diagnóstico usa a base [develop em aa5653e](https://github.com/brenofcunha/Biblio-Talk/tree/aa5653e39ed9d21a6fe8704f1b5ab2d8ecf91b79). Os caminhos do repositório mantêm o nome Biblio-Talk. Os textos visíveis usam Lume.
