<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/logo-escuro.png">
  <img src="docs/imagens/logo.png" alt="LUNÉ" height="64">
</picture>

**No seu tempo, do seu jeito.**

Um organizador pessoal completo, para organizar a vida sem esquecer de aproveitar a vida.

[![CI](https://github.com/liviaghirardi/personal_life_organizer/actions/workflows/ci.yml/badge.svg)](https://github.com/liviaghirardi/personal_life_organizer/actions/workflows/ci.yml)

**[Abrir o LUNÉ](https://lune-jade-sigma.vercel.app)** · [Como rodar](#como-rodar) · [Guia de desenvolvimento](docs/desenvolvimento.md)

![Uma ideia é anotada pelo botão +, vira tarefa de hoje e é concluída na Visão geral](docs/imagens/lune.gif)

</div>

## O conceito

Agenda num app, finanças numa planilha, estudos num caderno, metas esquecidas numa nota do celular. O LUNÉ junta tudo num lugar só, com três ideias:

- **Anotar primeiro, organizar depois.** O botão + guarda qualquer ideia em segundos; a caixa de entrada espera você decidir o que ela vira.
- **Tudo conversa.** Uma conta a pagar, uma revisão de concurso e um hábito são itens da mesma agenda. Um livro terminado avança a meta de leitura.
- **Sem culpa.** O que ficou para trás vira convite para reagendar, não alerta vermelho.

## Telas

|                                    Visão geral                                    |                                Agenda e rotina                                |
| :-------------------------------------------------------------------------------: | :---------------------------------------------------------------------------: |
| ![Visão geral, com prioridades, o dia e a semana](docs/imagens/visao-geral.webp)  |    ![Agenda semanal, com hábitos e compromissos](docs/imagens/agenda.webp)    |
|                              **Caderno de estudos**                               |                                **Financeiro**                                 |
| ![Página de aula com texto, código e lista de tarefas](docs/imagens/caderno.webp) | ![Resumo do mês, com entradas, saídas e saldo](docs/imagens/financeiro.webp)  |
|                               **Metas e objetivos**                               |                                **Biblioteca**                                 |
|                 ![Metas do ano e do mês](docs/imagens/metas.webp)                 | ![Livro em leitura, meta do ano e livros lidos](docs/imagens/biblioteca.webp) |
|                                    **Hábitos**                                    |                                **Tema escuro**                                |
|           ![Hábitos da semana e sequências](docs/imagens/habitos.webp)            |      ![Visão geral no tema escuro](docs/imagens/visao-geral-escuro.webp)      |

No celular, a navegação vai para a barra inferior, e o LUNÉ pode ser instalado como app:

<p align="center">
  <img src="docs/imagens/celular-visao-geral.webp" alt="Visão geral no celular" width="30%">
  <img src="docs/imagens/celular-agenda.webp" alt="Agenda no celular" width="30%">
  <img src="docs/imagens/celular-habitos.webp" alt="Hábitos no celular" width="30%">
</p>

<sub>Os prints são do app de verdade, com dados fictícios.</sub>

## O que ele faz

| Módulo                  | Destaques                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Visão geral**         | Prioridades do dia, progresso da semana e o que ficou para trás                                                        |
| **Agenda e rotina**     | Itens com repetição, hábitos com sequência, lembretes e Google Agenda nos dois sentidos                                |
| **Estudos e carreira**  | Caderno com comandos "/", notas e médias, concursos com revisão espaçada (1, 7 e 30 dias) e cronograma que se reajusta |
| **Financeiro**          | Contas, cartões com parcelas, orçamento, cofrinhos, metas e importação de extrato CSV                                  |
| **Saúde e autocuidado** | Refeições, água, treinos, consultas e skincare com validade dos produtos                                               |
| **Projetos pessoais**   | Quadro de ideias a concluídos, com tarefas que vão para a agenda                                                       |
| **Biblioteca**          | Leitura atual, progresso e avaliações                                                                                  |
| **Metas e objetivos**   | Metas do mês e do ano, algumas com progresso automático, e mural de conquistas                                         |
| **Diário pessoal**      | Registros com busca e etiquetas, protegidos por PIN                                                                    |

## Stack

| Camada           | Tecnologias                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------- |
| **Interface**    | React 19, TypeScript estrito, Vite, Tailwind CSS 4, React Router, Tiptap                    |
| **Dados no app** | TanStack Query, com atualização otimista e cópia local em IndexedDB                         |
| **Backend**      | Supabase: Postgres com RLS, Auth (Google), Storage, Edge Functions e `pg_cron`              |
| **PWA**          | Service worker, modo offline e Web Push                                                     |
| **Qualidade**    | Vitest, Testing Library, Playwright, axe, oxlint, Prettier, GitHub Actions e preview por PR |

## Arquitetura

```mermaid
flowchart LR
  subgraph aparelho["Navegador ou app instalado"]
    ui["Telas React<br/>um módulo por pasta"] --> query["TanStack Query"]
    query <--> local[("IndexedDB<br/>cópia e fila offline")]
    sw["Service worker"]
  end

  subgraph supabase["Supabase"]
    auth["Auth"]
    db[("Postgres com RLS")]
    storage["Storage"]
    cron["pg_cron"] --> functions["Edge Functions"]
    functions <--> db
  end

  ui -->|login com Google| auth
  query <-->|API| db
  ui <-->|arquivos| storage
  functions -->|Web Push| sw
  functions -->|eventos| google["Google Agenda"]
  claude["App do Claude"] --> mcp["Servidor MCP<br/>na Vercel"]
  mcp -->|token da pessoa| db
```

Algumas decisões:

- **Um modelo só para tudo o que tem dia.** Tarefas, eventos, lembretes e hábitos ficam em `items`, com repetição no padrão RFC 5545. Cada conclusão é uma linha própria: concluir a segunda não conclui a terça.
- **O banco protege os dados.** O app fala direto com o Postgres, e as regras de RLS garantem que cada pessoa só veja o que é dela. Elas têm testes próprios em SQL.
- **Funciona sem internet.** As ações do dia a dia entram numa fila e são enviadas, em ordem, quando a conexão volta. Financeiro, Médicos e Diário nunca são guardados no aparelho.
- **Regras difíceis em transação.** O reajuste do cronograma de um concurso é uma função do Postgres, com prévia e desfazer.
- **Acessível e leve.** Os testes conferem contraste, uso por teclado e telas de 360 px nos dois temas, e cada tela só é baixada quando é aberta.

```
src/
  app/        layout, rotas e navegação
  features/   um módulo por pasta (agenda, estudos, financeiro...)
  ui/         componentes reutilizáveis
  lib/        utilitários, Supabase e modo offline
  connector/  servidor MCP para o Claude
e2e/          testes ponta a ponta e gerador dos prints
supabase/     migrations, testes de RLS e Edge Functions
```

## Como rodar

Requer Node.js 22 ou mais recente e um projeto no [Supabase](https://supabase.com).

```bash
git clone https://github.com/liviaghirardi/personal_life_organizer.git
cd personal_life_organizer
npm install
cp .env.example .env.local   # preencha com a URL e a chave publicável do Supabase
npm run dev                  # http://localhost:5173
```

O banco, o login com Google, as notificações, os testes e o deploy estão no [guia de desenvolvimento](docs/desenvolvimento.md).

## Instalar no celular ou no computador

- **Android (Chrome):** abra o site e toque em "Instalar app" (ou menu ⋮ > Adicionar à tela inicial).
- **iPhone (Safari):** toque em Compartilhar > Adicionar à Tela de Início.
- **Computador (Chrome/Edge):** clique no ícone de instalar na barra de endereço.

## Usar pelo Claude

O LUNÉ também funciona por conversa, como conector do Claude: "o que eu tenho hoje?", "anota: pagar o boleto da faculdade", "perdi três dias de estudo, reajusta o cronograma". O acesso é pedido na tela, vale só para a agenda, a caixa de entrada e os concursos, e pode ser desligado em Configurações. O passo a passo está no [guia de desenvolvimento](docs/desenvolvimento.md#conector-do-claude).

## Do protótipo à v1.0

O LUNÉ começou num [protótipo de telas](design/prototipo-lune/README.md) e foi construído em fases, com uma issue e um pull request por entrega. O histórico está nas [issues](https://github.com/liviaghirardi/personal_life_organizer/issues?q=is%3Aissue) e nos [pull requests](https://github.com/liviaghirardi/personal_life_organizer/pulls?q=is%3Apr).
