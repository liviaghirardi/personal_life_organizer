-- Lista de compras (#52): de onde veio cada item.
--
-- source diz o módulo (avulso, skincare ou dieta) e fica mesmo depois que o
-- produto ou a refeição saem: a lista continua mostrando "Skincare" ou
-- "Dieta". As ligações (skincare_product_id, meal_id) só valem com a origem
-- certa.

create type public.shopping_source as enum ('avulso', 'skincare', 'dieta');

alter table public.shopping_items
  add column source public.shopping_source not null default 'avulso',
  add column meal_id uuid,
  add constraint shopping_items_meal_fk foreign key (meal_id, user_id)
    references public.meals (id, user_id) on delete set null (meal_id),
  add constraint shopping_items_skincare_source check (
    skincare_product_id is null or source = 'skincare'
  ),
  add constraint shopping_items_meal_source check (meal_id is null or source = 'dieta');

comment on column public.shopping_items.source is 'Módulo de onde o item veio; continua valendo depois que a ligação some.';

-- Itens que já vieram do skincare (#51).
update public.shopping_items set source = 'skincare' where skincare_product_id is not null;

create index shopping_items_meal_idx on public.shopping_items (meal_id, user_id)
  where meal_id is not null;
-- Comprados recentes (a lista mostra os últimos).
create index shopping_items_user_checked_idx on public.shopping_items (user_id, checked_at desc)
  where checked_at is not null;
