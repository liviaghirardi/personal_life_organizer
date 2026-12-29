# LUNÉ · personal_life_organizer

[![CI](https://github.com/liviaghirardi/personal_life_organizer/actions/workflows/ci.yml/badge.svg)](https://github.com/liviaghirardi/personal_life_organizer/actions/workflows/ci.yml)

> No seu tempo, do seu jeito.

LUNÉ é um organizador pessoal completo (Personal Life Organizer): um painel central para compromissos, estudos, trabalho, finanças, saúde, projetos, leituras, metas e um diário. O conceito é organizar a vida sem esquecer de aproveitar a vida.

![Visão geral do LUNÉ](design/prototipo-lune/telas/01-visao-geral.png)

## Módulos

1. Visão geral
2. Agenda e rotina
3. Estudos e carreira
4. Financeiro
5. Saúde e autocuidado
6. Projetos pessoais
7. Biblioteca
8. Metas e objetivos
9. Diário pessoal

**Acesse:** https://lune-jade-sigma.vercel.app

## Computador e celular

O LUNÉ é um único app web responsivo: no computador ele tem o menu lateral, e no celular a navegação fica na barra inferior. Ele também é um **PWA**, então dá para instalar no celular como um app:

- **Android (Chrome):** abra o site e toque em "Instalar app" (ou menu ⋮ > Adicionar à tela inicial).
- **iPhone (Safari):** toque em Compartilhar > Adicionar à Tela de Início.
- **Computador (Chrome/Edge):** clique no ícone de instalar na barra de endereço.

Depois de instalado, ele abre em tela cheia e com ícone próprio. Quando o navegador permite, há também um botão em Configurações > LUNÉ como app.

## Cópia dos dados

Em Configurações > Cópia dos seus dados dá para baixar tudo em JSON ou um módulo em planilhas CSV (dentro de um .zip). Arquivos enviados (fotos, materiais e certificados) não entram, e ainda não há importação da cópia. Uma tabela ou coluna nova no banco precisa entrar em `src/features/settings/backup.ts`; o typecheck avisa se faltar.

### Sem internet

- As telas já visitadas abrem com os últimos dados, guardados no aparelho.
- O que você faz no dia a dia fica numa fila e é enviado, na ordem, quando a conexão volta, mesmo que o app tenha sido fechado: anotar na caixa de entrada, criar, editar, excluir e concluir itens, lista de compras, refeições, água, séries de treino, skincare, questões, tópicos estudados, prática e páginas do caderno.
- Os outros cadastros (disciplinas, concursos, refeições do plano, revisão semanal etc.) precisam de conexão e avisam se não der para salvar.
- Financeiro, Médicos e Diário nunca são guardados no aparelho, por causa do PIN, e pedem internet.

O código fica em `src/lib/offline/`. Para uma ação nova funcionar sem internet, declare-a com `offlineAction` e use-a com `useOfflineAction`.

## Notificações

Em Configurações > Notificações cada aparelho é ligado por um botão; o convite também aparece ao escolher o lembrete de um item. O LUNÉ envia:

- os **lembretes dos itens** e as capturas da caixa de entrada com hora marcada, no horário (itens sem horário lembram às 8h);
- o **resumo do dia** às 6h, se estiver ligado e houver algo marcado.

Os horários seguem o fuso do aparelho usado por último. No iPhone e no iPad, só funciona com o LUNÉ instalado na Tela de Início.

A cada minuto o `pg_cron` chama a Edge Function `supabase/functions/send-notifications`, que calcula o que vence (`due.ts`) e envia por Web Push (`run.ts`). O recebimento fica em `public/push-sw.js`. Os aparelhos ficam em `private.push_subscriptions`, fora da API. Para publicar a função:

```bash
npx supabase functions deploy send-notifications --use-api
```

Ela usa dois segredos do projeto, `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`; a pública é a mesma de `src/features/notifications/push.ts`. Trocar o par exige trocar nos dois lugares, e cada aparelho se inscreve de novo ao abrir o app.

## Google Agenda

Em Configurações > Google Agenda dá para enviar os eventos do LUNÉ (`kind = 'evento'`) para uma agenda própria, chamada LUNÉ, dentro do Google Agenda. É mão única: o que mudar no Google não volta. Desligar apaga essa agenda no Google.

Um gatilho em `items` marca que algo mudou, e o `pg_cron` chama a Edge Function `supabase/functions/google-calendar`, que compara e envia só as diferenças. O acesso ao Google fica no Vault do Supabase.

Configuração, uma vez só, no mesmo projeto do Google Cloud usado no login:

1. **APIs e serviços > Biblioteca:** ativar a Google Calendar API.
2. **Google Auth Platform > Acesso a dados:** adicionar o escopo `https://www.googleapis.com/auth/calendar.app.created`.
3. **Google Auth Platform > Público-alvo:** publicar o app. Em modo de teste, o Google derruba o acesso a cada 7 dias.
4. **Clientes > o cliente do login > URIs de redirecionamento autorizados:** adicionar `https://lune-jade-sigma.vercel.app/configuracoes/google-agenda` e `http://localhost:5173/configuracoes/google-agenda`. Os previews dos PRs não conectam.
5. **Supabase > Edge Functions > Secrets:** criar `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, com os dados desse cliente.

A função é publicada com `npx supabase functions deploy google-calendar --use-api`.

## Como rodar

Requer Node.js 22 ou mais recente.

```bash
npm install
cp .env.example .env.local   # e preencha com a URL e a chave publicável do Supabase
npm run dev                  # servidor de desenvolvimento em http://localhost:5173
```

Para testar no celular na mesma rede Wi-Fi: `npm run dev -- --host` e abra o endereço "Network" que aparecer no terminal.

| Script              | O que faz                                                   |
| ------------------- | ----------------------------------------------------------- |
| `npm run dev`       | Servidor de desenvolvimento                                 |
| `npm run build`     | Checa os tipos e gera a versão de produção em `dist/`       |
| `npm run preview`   | Serve o build (é aqui que o PWA e o modo offline funcionam) |
| `npm run lint`      | Lint com oxlint                                             |
| `npm run format`    | Formata com Prettier                                        |
| `npm run typecheck` | Checagem de tipos (TypeScript estrito)                      |
| `npm test`          | Testes com Vitest e Testing Library                         |
| `npm run e2e:db`    | Liga o Supabase local dos testes ponta a ponta (Docker)     |
| `npm run e2e`       | Testes ponta a ponta com Playwright                         |
| `npm run icons`     | Gera os ícones do app a partir de `public/favicon.svg`      |

### Testes ponta a ponta

Os testes em `e2e/` abrem o app num navegador de verdade, em tamanho de computador e de celular (360 px), e passam por login, captura rápida, hábitos e caderno. Também conferem a acessibilidade de todas as telas, nos temas claro e escuro, se nada estoura a largura e se dá para usar só o teclado. Uma tela nova entra na lista no fim de `e2e/dados.ts`, e o nome dela, em `handle` em `src/app/routes.tsx`. Eles usam só o Supabase **local**, com as mesmas migrations, e nunca o banco de produção. Só a tela do Google é simulada. Cada teste cria a própria conta; `npx supabase db reset` limpa tudo.

Com o Docker aberto:

```bash
npx playwright install chromium   # uma vez
npm run e2e:db                    # liga o banco local (a primeira vez baixa as imagens)
npm run e2e
npx supabase stop                 # desliga o banco local
```

Depois de criar uma migration, `npx supabase db reset` recria o banco local com ela. No CI, os testes rodam em todo PR; se algum falhar, o relatório fica nos artefatos da execução.

### Desempenho

- **Cada tela é baixada só quando é aberta.** Uma tela nova entra em `src/app/routes.tsx` com `lazyPage`; só o login, a Visão geral e o menu Mais vêm no pacote inicial. Depois da primeira visita, o service worker guarda todas para uso sem internet.
- **As fontes são do próprio app** (`src/fonts.css`), sem Google Fonts.
- **O tempo real do Supabase fica fora do pacote**, porque o app não usa. Para usar, tire o alias de `vite.config.ts`.

A meta é nota acima de 85 em desempenho no Lighthouse, no modo celular. Meça no site publicado ou no `npm run preview`, numa janela anônima; o `npm run dev` não serve para isso.

### Deploy

A Vercel publica automaticamente: cada merge na `main` vai para produção, e cada PR ganha um link de preview. As variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` ficam configuradas no projeto da Vercel.

### Supabase

O banco, o login e os arquivos ficam no Supabase. As migrations ficam em `supabase/migrations/` e são aplicadas pelo Supabase CLI (já instalado como dependência). Esta versão do CLI usa o banco **local** por padrão, por isso os scripts passam `--remote`:

```bash
npx supabase login                                      # uma vez
npx supabase link --project-ref oczdengpgagzylrltvaf    # uma vez
npx supabase migration new nome_da_migration
npm run db:push        # aplica as migrations novas no projeto
npm run db:types       # gera src/lib/database.types.ts a partir do banco
npm run db:test-rls    # testa o RLS numa transação desfeita no final
```

#### Modelo de dados

| Tabela                 | Para quê                                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`             | Nome usado nas saudações e foto. Criado sozinho no primeiro login.                                                                                                                                 |
| `items`                | Tudo o que tem dia ou pode ser feito: tarefas, eventos, lembretes e hábitos (`kind`), de qualquer módulo (`area`). Tem data, horário, repetição (`rrule`, RFC 5545), lembrete e prioridade do dia. |
| `item_completions`     | Uma linha por ocorrência concluída. Concluir o dia 10 de um hábito não conclui o dia 11.                                                                                                           |
| `inbox`                | Capturas rápidas do botão +, ainda por organizar.                                                                                                                                                  |
| `contests`             | Concursos: órgão, cargo, banca, data da prova (contagem regressiva), link do edital e plano de estudo (`study_minutes` por dia da semana, `topic_minutes`).                                        |
| `contest_subjects`     | Matérias do edital de cada concurso, com peso opcional.                                                                                                                                            |
| `contest_topics`       | Tópicos de cada matéria. `studied_on` marca o dia do estudo (base das revisões); `study_item_id` é a tarefa "Estudar …" na agenda.                                                                 |
| `topic_reviews`        | Revisões espaçadas (1, 7 e 30 dias). Cada revisão é um item da agenda; esta tabela liga o tópico ao item e guarda o intervalo.                                                                     |
| `contest_days_off`     | Dias sem estudo de um concurso: o cronograma não coloca nada neles.                                                                                                                                |
| `schedule_adjustments` | Reajustes aplicados ao cronograma (o que mudou de dia), para desfazer o último.                                                                                                                    |
| `question_logs`        | Acertos e erros por matéria (e, se quiser, por tópico) em cada data.                                                                                                                               |

Todas as tabelas têm RLS: cada pessoa só lê e escreve os próprios dados. Nas tabelas de estudos, cada filha aponta para o pai por `(id, user_id)`, então o banco garante que tudo de um concurso é da mesma pessoa. Excluir um tópico tira as revisões dele da agenda. O reajuste do cronograma (empurrar, redistribuir até a prova, pular dias) fica todo na função `adjust_contest_schedule`, com prévia (`p_apply = false`) e `undo_schedule_adjustment` para desfazer; itens concluídos nunca mudam de dia. Os tipos para o app ficam em `src/lib/db.ts` (`Item`, `NewItem`, `InboxEntry`...).

### Login com Google

O login usa o Supabase Auth com o Google. A configuração fica em três lugares:

1. **Google Cloud Console** (APIs e serviços > Credenciais): um ID do cliente OAuth do tipo "Aplicativo da Web", com o URI de redirecionamento `https://oczdengpgagzylrltvaf.supabase.co/auth/v1/callback`.
2. **Supabase** (Authentication > Sign In / Providers > Google): ativado, com o Client ID e o Client Secret do passo 1.
3. **Supabase** (Authentication > URL Configuration): Site URL `https://lune-jade-sigma.vercel.app` e, em Redirect URLs, `http://localhost:5173/**`, `https://lune-jade-sigma.vercel.app/**` e `https://*-liviaghirardi52-1469s-projects.vercel.app/**` (previews dos PRs).

### Estrutura

```
src/
  app/        layout, rotas e navegação
  features/   um módulo por pasta (agenda, estudos, financeiro...)
  ui/         componentes reutilizáveis
  lib/        utilitários e clientes (Supabase etc.)
e2e/          testes ponta a ponta (Playwright)
supabase/     configuração do CLI, migrations e Edge Functions
```

## Status

Em desenvolvimento (Fase 0 · Setup). O desenvolvimento está dividido em 8 fases, acompanhadas pelos [milestones e issues](https://github.com/liviaghirardi/personal_life_organizer/issues).

- [Protótipo das telas](design/prototipo-lune/README.md)

## Stack

React + Vite + TypeScript, Tailwind CSS, Supabase (banco, login e arquivos), Tiptap (caderno e diário), PWA e deploy na Vercel.
