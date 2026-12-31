# Tom de voz do LUNÉ

O LUNÉ fala como uma amiga organizada: natural, leve e objetiva. Ele acolhe, mostra o próximo passo e não cobra. Vale para telas, avisos, notificações e para o conector do Claude.

## O que fazer

- **Falar com a pessoa, em frases curtas.** "Vamos organizar seu dia?"
- **Dizer o que dá para fazer agora.** Toda mensagem de erro ou tela vazia aponta um próximo passo.
- **Tratar pausa e dia livre como coisa boa.** "Nada marcado neste dia. Aproveite."
- **Comemorar sem exagero.** Uma frase e, para o que foi concluído, a estrela.
- **Usar palavras do dia a dia.** "Não deu para salvar agora", e não "Falha na requisição".
- **Ser direto quando há dinheiro, saúde ou prazo de entrega.** Acolher não é esconder: a data e o valor sempre aparecem.

## O que evitar

| Evite                                | Prefira                                 | Por quê                                   |
| ------------------------------------ | --------------------------------------- | ----------------------------------------- |
| "Atrasado há 7 dias"                 | "Era 06/03"   | Contar o atraso só aumenta o peso         |
| "Você não concluiu 3 tarefas"        | "Ficou para hoje?"                      | Convida a decidir em vez de apontar falha |
| "Você esqueceu de pagar"             | "Em aberto", "venceu 05/12"             | Informa o fato, sem supor o motivo        |
| "Retorno atrasado"                   | "Hora de marcar"                        | Mostra a ação                             |
| "Erro 500", "Operação inválida"      | "Não deu para salvar agora."            | A pessoa não precisa saber o termo        |
| "Parabéns!!! Você arrasou!!!"        | "Tudo feito por hoje."                  | Leve, sem forçar entusiasmo               |

Também ficam de fora: emojis, letras maiúsculas para dar ênfase, "deveria" e comparações com outras pessoas.

### Cores

- O que ficou para trás usa o amarelo suave (`butter`), nunca vermelho ou rosa.
- `danger` fica só para limite de gasto ultrapassado.
- `rose-dust` pode marcar o que é para hoje ou amanhã, confirmações de exclusão e dados com problema.
- A cor nunca aparece sozinha: o texto diz a mesma coisa.

## Mensagens por situação

| Situação                 | Mensagem                                                                         |
| ------------------------ | -------------------------------------------------------------------------------- |
| Boas-vindas, no login    | Que bom te ver por aqui                                                          |
| Boas-vindas, no início   | Que bom ter você por aqui, Luna.                                                 |
| Começo do dia            | Vamos organizar seu dia? São 2 prioridades e 1 compromisso, no seu ritmo.        |
| Dia vazio                | Seu dia está livre. Se algo surgir, é só anotar no +.                            |
| Dia vazio, na agenda     | Nada marcado neste dia. Aproveite.                                               |
| Tarefa concluída         | A estrela. Quando o item sai da lista: Boa! Marcado como feito.                  |
| Dia concluído            | Tudo feito por hoje. Aproveite o resto do dia.                                   |
| Tarefa que ficou         | Ficou para hoje? Tudo bem, amanhã é uma nova oportunidade.                       |
| Prazo que passou         | Era 06/03                                                                  |
| Estudo que ficou         | Ficou para trás                                                                  |
| Conta que venceu         | Em aberto · venceu 05/12                                                         |
| Retorno médico           | Hora de marcar. O retorno era em 05/12/2026. Que tal marcar?                     |
| Tarefa arquivada         | Arquivado. Sem culpa.                                                            |
| Meta alcançada           | Meta alcançada. Mais uma estrela no seu mural!                                   |
| Erro ao salvar           | Não deu para salvar agora. Confira sua conexão e tente de novo.                  |
| Erro ao carregar         | Não deu para carregar a agenda agora. (com o botão "Tentar de novo")             |
| Página não encontrada    | Essa página se perdeu no caminho. Tudo bem, acontece.                            |
| Campo com problema       | Use um valor como 500,00, ou deixe em branco.                                    |

## Antes de publicar um texto

1. Dá para entender em uma leitura?
2. Diz o que fazer em seguida?
3. Soaria bem em um dia ruim?

O teste `src/test/tomDeVoz.test.ts` barra as palavras de cobrança mais comuns. Ele não substitui a leitura: o resto do guia depende de quem escreve.
