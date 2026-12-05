create table public.eden_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  current jsonb not null check (jsonb_typeof(current) = 'object' and octet_length(current::text) <= 2000000),
  previous jsonb check (previous is null or (jsonb_typeof(previous) = 'object' and octet_length(previous::text) <= 2000000))
);
alter table public.eden_saves enable row level security;
revoke all on public.eden_saves from public, anon, authenticated;
grant select, insert on public.eden_saves to authenticated;
grant update (revision, current, previous) on public.eden_saves to authenticated;
create policy eden_saves_read on public.eden_saves for select to authenticated
  using ((select auth.uid()) = user_id and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));
create policy eden_saves_create on public.eden_saves for insert to authenticated
  with check ((select auth.uid()) = user_id and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));
create policy eden_saves_update on public.eden_saves for update to authenticated
  using ((select auth.uid()) = user_id and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false))
  with check ((select auth.uid()) = user_id and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));
