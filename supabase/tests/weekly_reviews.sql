-- Teste da revisão semanal: campos, lembrete de domingo e RLS.
-- Roda numa transação desfeita no final.
--   npm run db:test-rls
-- Cada linha do resultado é uma checagem; todas devem vir com ok = true.

begin;

create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;

insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

-- ---------------------------------------------------------------- usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

-- Semana de segunda 21/12/2026 a domingo 27/12/2026. Salvar de novo atualiza.
insert into public.weekly_reviews (week_start, priorities, learnings)
values ('2026-12-21', 'Prova', 'Descansar ajuda');
insert into public.weekly_reviews (week_start, priorities, learnings)
values ('2026-12-21', 'Prova e projeto', 'Descansar ajuda')
on conflict (user_id, week_start) do update set priorities = excluded.priorities;
insert into checks select 'Uma revisão por semana, e salvar de novo atualiza',
  (select count(*) = 1 and min(priorities) = 'Prova e projeto' from public.weekly_reviews);

do $$
begin
  insert into public.weekly_reviews (week_start) values ('2026-12-22');
  insert into checks values ('Semana começa na segunda', false);
exception when check_violation then
  insert into checks values ('Semana começa na segunda', true);
end $$;

do $$
begin
  perform public.enable_weekly_review_reminder('2026-12-26');
  insert into checks values ('Lembrete só no domingo', false);
exception when invalid_parameter_value then
  insert into checks values ('Lembrete só no domingo', true);
end $$;

select public.enable_weekly_review_reminder('2026-12-27');
insert into checks select 'Cria o item que se repete todo domingo',
  (select i.date = '2026-12-27' and i.kind = 'lembrete' and i.rrule = 'FREQ=WEEKLY;BYDAY=SU'
     from public.items i join public.weekly_review_reminders r on r.item_id = i.id);
insert into checks select 'Semana já revisada não lembra',
  (select array_agg(occurrence_date) = array['2026-12-27'::date] from public.item_completions);

insert into public.weekly_reviews (week_start) values ('2026-12-28');
insert into checks select 'Salvar, mesmo em branco, conclui o domingo',
  exists (select 1 from public.item_completions where occurrence_date = '2027-01-03');

update public.items set archived_at = now();
select public.enable_weekly_review_reminder('2026-12-27');
insert into checks select 'Ligar de novo não duplica e desarquiva',
  (select count(*) = 1 and bool_and(archived_at is null) from public.items);

do $$
begin
  insert into public.weekly_reviews (user_id, week_start)
  values ('00000000-0000-4000-a000-00000000000b', '2026-12-21');
  insert into checks values ('Não cria em nome de B', false);
exception when insufficient_privilege then
  insert into checks values ('Não cria em nome de B', true);
end $$;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê nada de A',
  not exists (select 1 from public.weekly_reviews)
  and not exists (select 1 from public.weekly_review_reminders);
update public.weekly_reviews set priorities = 'mudado';
delete from public.weekly_reviews;
delete from public.weekly_review_reminders;

-- ---------------------------------------------------------------- anon
reset role;
set local role anon;
do $$
begin
  perform count(*) from public.weekly_reviews;
  insert into checks values ('Anônimo não lê', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê', true);
end $$;
do $$
begin
  perform public.enable_weekly_review_reminder('2026-12-27');
  insert into checks values ('Anônimo não liga lembrete', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não liga lembrete', true);
end $$;

-- ---------------------------------------------------------------- de volta a A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks select 'B não mexeu nos dados de A',
  (select count(*) = 2 and bool_and(priorities <> 'mudado') from public.weekly_reviews)
  and exists (select 1 from public.weekly_review_reminders);

delete from public.weekly_review_reminders;
insert into checks select 'Desligar tira o item da agenda', not exists (select 1 from public.items);

select public.enable_weekly_review_reminder('2027-01-10');
delete from public.items;
insert into checks select 'Excluir o item desliga o lembrete e mantém as revisões',
  not exists (select 1 from public.weekly_review_reminders)
  and (select count(*) = 2 from public.weekly_reviews);

reset role;
select name, ok from checks order by ok, name;

rollback;
