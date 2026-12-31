# Desenvolvimento do LUNÉ

Como rodar, testar, publicar e configurar cada parte. A apresentação do projeto fica no [README](../README.md).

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
| `npm run prints`    | Refaz os prints e o GIF do README                           |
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

### Prints do README

As imagens de `docs/imagens/` são do app de verdade, com dados fictícios (`e2e/prints/vitrine.ts`) no Supabase local. Para refazê-las depois de mudar uma tela, com o Docker aberto e o banco local ligado:

```bash
npm run prints
```

### Componentes base

Ficam em `src/ui/` e aparecem todos em `/ui` (fora do menu, com login). Antes de escrever classes à mão, veja se um deles resolve:

- `Button`, `Input`, `Select`, `Checkbox`, `Field`, `Card`, `Badge`, `Tabs`, `ProgressBar`, `EmptyState`
- `Dialog` é a janela (modal) e `useToast` mostra um aviso curto
- Um `Link` com cara de botão usa `buttonClass()`, de `src/ui/styles.ts`

As cores, fontes e raios são tokens do Tailwind no `@theme` de `src/index.css` (o Tailwind 4 dispensa o `tailwind.config`). Os ícones vêm só do `lucide-react`.

### Tom de voz

Todo texto que aparece no app segue o guia em [design/tom-de-voz.md](design/tom-de-voz.md).

### Marca

Os arquivos do logotipo ficam em `public/brand/`, prontos para usar fora do app:

| Arquivo                         | Quando usar                     |
| ------------------------------- | ------------------------------- |
| `lune-horizontal-plum.svg`      | Símbolo e nome, em fundo claro  |
| `lune-horizontal-porcelain.svg` | Símbolo e nome, em fundo escuro |
| `lune-simbolo-plum.svg`         | Só o símbolo, em fundo claro    |
| `lune-simbolo-porcelain.svg`    | Só o símbolo, em fundo escuro   |

O nome está em curvas (Cormorant Garamond 600), então aparece igual sem a fonte instalada. Dentro do app, use `src/ui/Logo.tsx`, que tem o mesmo desenho em duas cores. O favicon e os ícones saem de `public/favicon.svg` com `npm run icons`.

### Issues, PRs e quadro

Os modelos de issue (funcionalidade e bug) ficam em `.github/ISSUE_TEMPLATE`, e o de PR, com a checklist, em `.github/pull_request_template.md`. O [quadro](https://github.com/users/liviaghirardi/projects/5) tem as colunas Backlog, A fazer, Fazendo, Em revisão e Feito.

Para renomear uma coluna pela API, envie o `id` de cada opção: sem ele, o GitHub cria opções novas e os cartões perdem a situação.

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

Em Configurações > Google Agenda dá para enviar os eventos do LUNÉ (`kind = 'evento'`) para uma agenda própria, chamada LUNÉ, dentro do Google Agenda. As outras agendas do Google aparecem no LUNÉ só para consulta: o que mudar lá aparece aqui, e nada é alterado lá. Desligar apaga a agenda LUNÉ no Google e as cópias daqui.

Um gatilho em `items` marca que algo mudou, e o `pg_cron` chama a Edge Function `supabase/functions/google-calendar`, que compara e envia só as diferenças. O acesso ao Google fica no Vault do Supabase.

A leitura (`read.ts`) roda a cada 10 minutos: guarda em `google_calendars` e `google_calendar_events` os últimos 30 dias e os próximos 12 meses das agendas visíveis. São cópias, trocadas inteiras a cada leitura, e só a função escreve nelas. Quem conectou sem a permissão de leitura continua só enviando.

Configuração, uma vez só, no mesmo projeto do Google Cloud usado no login:

1. **APIs e serviços > Biblioteca:** ativar a Google Calendar API.
2. **Google Auth Platform > Acesso a dados:** adicionar os escopos `https://www.googleapis.com/auth/calendar.app.created` e `https://www.googleapis.com/auth/calendar.readonly`. O aviso de que o app precisa de verificação não impede o uso pessoal.
3. **Google Auth Platform > Público-alvo:** publicar o app. Em modo de teste, o Google derruba o acesso a cada 7 dias.
4. **Clientes > o cliente do login > URIs de redirecionamento autorizados:** adicionar `https://lune-jade-sigma.vercel.app/configuracoes/google-agenda` e `http://localhost:5173/configuracoes/google-agenda`. Os previews dos PRs não conectam.
5. **Supabase > Edge Functions > Secrets:** criar `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, com os dados desse cliente.

A função é publicada com `npx supabase functions deploy google-calendar --use-api`.

## Conector do Claude

O LUNÉ tem um servidor MCP em `https://lune-jade-sigma.vercel.app/api/mcp`. Com ele, o app do Claude vê a agenda, anota, cria, edita e conclui itens e reajusta o cronograma dos concursos.

### Configurar o Supabase (uma vez)

1. **Authentication > URL Configuration:** a Site URL precisa ser `https://lune-jade-sigma.vercel.app`, porque a pergunta "Permitir?" abre nela.
2. **Authentication > OAuth Server:** ligar o servidor OAuth 2.1, com o caminho de autorização `/oauth/consent`. Deixar **desligado** o registro dinâmico de clientes: assim, só o Claude se conecta.
3. **Authentication > OAuth Apps:** criar um aplicativo chamado `Claude`, do tipo público, com o endereço de retorno `https://claude.ai/api/mcp/auth_callback`. Copiar o Client ID.

### Conectar no Claude

1. Em Configurações > Conectores, adicionar um conector personalizado com o endereço `https://lune-jade-sigma.vercel.app/api/mcp`.
2. Nas configurações avançadas, escolher usar o próprio cliente OAuth e colar o Client ID.
3. Conectar, entrar com o Google e tocar em Permitir.

Para tirar o acesso: LUNÉ > Configurações > Aplicativos conectados.

### Como funciona

- O login é o OAuth do Supabase, e o servidor usa o token da pessoa com a chave publicável. Não há chave de serviço, e o RLS vale como no app. O token é conferido no Supabase a cada pedido, então desconectar vale na hora.
- O token de um conector tem `client_id`; o do app, não. Políticas restritivas deixam o conector só com a agenda, a caixa de entrada e os concursos, e `check_connector_request` limita as funções. **Uma tabela nova precisa da política "Conectores: sem acesso"**, ou entrar na lista de `supabase/tests/connector_access.sql`.
- Contas a pagar aparecem na agenda, mas só mudam no LUNÉ: concluir uma delas lança o pagamento no Financeiro.
- As anotações dos itens de Financeiro, Saúde e Diário não são enviadas.
- `reajustar_cronograma` primeiro devolve a prévia e um código. Só aplica com esse código, e se nada tiver mudado desde a prévia. O servidor não tem como saber se a pessoa disse sim: quem pergunta é o Claude.
- O "hoje" do conector é o de Brasília.

O código fica em `src/connector/` (servidor e ferramentas) e `src/features/connector/` (telas). Os imports de `src/connector/` levam `.ts` no fim, porque rodam no Node da Vercel. Os testes são `e2e/conector.e2e.ts`, com o login completo no Supabase local, e `supabase/tests/connector_access.sql`.
