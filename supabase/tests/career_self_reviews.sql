-- Teste da autoavaliação mensal: três campos, um por mês, lembrete e RLS.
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

insert into public.career_self_reviews (month, went_well, to_improve, goal)
values ('2027-01-01', 'Entregas', 'Prazos', 'Falar em público');
insert into checks select 'Guarda os três campos',
  (select went_well = 'Entregas' and to_improve = 'Prazos' and goal = 'Falar em público'
     from public.career_self_reviews);

do $$
begin
  insert into public.career_self_reviews (month, goal) values ('2027-01-01', 'Outra');
  insert into checks values ('Uma por mês', false);
exception when unique_violation then
  insert into checks values ('Uma por mês', true);
end $$;

do $$
begin
  insert into public.career_self_reviews (month, goal) values ('2027-02-15', 'Meta');
  insert into checks values ('Mês é sempre o dia 1', false);
exception when check_violation then
  insert into checks values ('Mês é sempre o dia 1', true);
end $$;

do $$
begin
  insert into public.career_self_reviews (month, went_well, goal) values ('2027-02-01', '  ', E'\n');
  insert into checks values ('Não guarda tudo em branco', false);
exception when check_violation then
  insert into checks values ('Não guarda tudo em branco', true);
end $$;

do $$
begin
  perform public.enable_review_reminder('2027-01-30');
  insert into checks values ('Lembrete só no último dia', false);
exception when invalid_parameter_value then
  insert into checks values ('Lembrete só no último dia', true);
end $$;

-- Ligar com janeiro já avaliado: janeiro sai concluído.
select public.enable_review_reminder('2027-01-31');
insert into checks select 'Cria o item que se repete no último dia',
  (select i.date = '2027-01-31' and i.kind = 'lembrete' and i.reminder_minutes = 0
      and i.rrule = 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1'
     from public.items i join public.career_review_reminders r on r.item_id = i.id);
insert into checks select 'Mês já avaliado não lembra',
  (select array_agg(occurrence_date) = array['2027-01-31'::date] from public.item_completions);

insert into public.career_self_reviews (month, goal) values ('2027-02-01', 'Meta');
insert into checks select 'Avaliar conclui o lembrete do mês (28/02)',
  exists (select 1 from public.item_completions where occurrence_date = '2027-02-28');
insert into public.career_self_reviews (month, goal) values ('2026-12-01', 'Antiga');
insert into checks select 'Mês anterior ao lembrete não conclui nada',
  (select count(*) = 2 from public.item_completions);
delete from public.career_self_reviews where month = '2027-02-01';
insert into checks select 'Excluir reabre o lembrete',
  not exists (select 1 from public.item_completions where occurrence_date = '2027-02-28');

-- Arquivado na agenda: ligar de novo traz o mesmo item de volta.
update public.items set archived_at = now();
select public.enable_review_reminder('2027-01-31');
insert into checks select 'Ligar de novo não duplica e desarquiva',
  (select count(*) = 1 and bool_and(archived_at is null) from public.items);

do $$
begin
  insert into public.career_self_reviews (user_id, month, goal)
  values ('00000000-0000-4000-a000-00000000000b', '2027-03-01', 'Em nome de B');
  insert into checks values ('Não cria em nome de B', false);
exception when insufficient_privilege then
  insert into checks values ('Não cria em nome de B', true);
end $$;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê nada de A',
  not exists (select 1 from public.career_self_reviews)
  and not exists (select 1 from public.career_review_reminders);
update public.career_self_reviews set goal = 'mudado';
delete from public.career_self_reviews;
delete from public.career_review_reminders;

-- ---------------------------------------------------------------- anon
reset role;
set local role anon;
do $$
begin
  perform count(*) from public.career_self_reviews;
  insert into checks values ('Anônimo não lê', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê', true);
end $$;
do $$
begin
  perform public.enable_review_reminder('2027-01-31');
  insert into checks values ('Anônimo não liga lembrete', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não liga lembrete', true);
end $$;

-- ---------------------------------------------------------------- de volta a A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não mexeu nos dados de A',
  (select count(*) = 2 and bool_and(goal <> 'mudado') from public.career_self_reviews)
  and exists (select 1 from public.career_review_reminders);

delete from public.career_review_reminders;
insert into checks select 'Desligar tira o item da agenda', not exists (select 1 from public.items);

select public.enable_review_reminder('2027-03-31');
delete from public.items;
insert into checks select 'Excluir o item desliga o lembrete e mantém as avaliações',
  not exists (select 1 from public.career_review_reminders)
  and (select count(*) = 2 from public.career_self_reviews);

reset role;
select name, ok from checks order by ok, name;

rollback;
