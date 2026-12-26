-- Configurações (#58): foto própria, tema e preferências de notificação no perfil.
--
-- A foto escolhida vai para o bucket privado `materials`, em
-- "<user_id>/perfil/...", com as políticas que o bucket já tem. Sem ela, vale
-- a da conta Google (avatar_url).
--
-- As notificações em si chegam na #68; aqui fica só a escolha da pessoa.

alter table public.profiles
  add column avatar_path text check (char_length(avatar_path) <= 500),
  add column theme text not null default 'claro' check (theme in ('claro', 'escuro', 'sistema')),
  add column notify_reminders boolean not null default true,
  add column notify_daily_summary boolean not null default false,
  add constraint profiles_avatar_own_folder
    check (avatar_path is null or starts_with(avatar_path, id::text || '/perfil/'));

comment on column public.profiles.avatar_path is 'Foto enviada pela pessoa (bucket materials); sem ela, vale avatar_url.';
comment on column public.profiles.theme is 'claro, escuro ou sistema (segue o aparelho).';
comment on column public.profiles.notify_reminders is 'Receber notificação dos lembretes dos itens.';
comment on column public.profiles.notify_daily_summary is 'Receber o resumo do dia pela manhã.';
