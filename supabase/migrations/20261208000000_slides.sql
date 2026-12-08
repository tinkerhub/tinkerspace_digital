-- Website link screens shown on TVs after the built-in Makers and Calendar views.
create table slides (
  id bigint generated always as identity primary key,
  title text not null,
  url text not null check (url ~ '^https://'),
  duration_ms integer not null default 20000 check (duration_ms >= 5000),
  space_id bigint references spaces(id) on delete cascade, -- null = every space
  enabled boolean not null default true,
  reload_version integer not null default 0, -- bump to make TVs load the page again
  created_at timestamptz not null default now()
);

-- Only users listed here may change anything. No policies on this table, so
-- it is not readable or writable through the API.
create table admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table admins enable row level security;

-- Keeps existing logins working. Review the user list before applying.
insert into admins (user_id) select id from auth.users;

create function public.is_admin() returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
grant execute on function public.is_admin() to anon, authenticated;

alter table slides enable row level security;
create policy "anon read slides" on slides for select using (true);
create policy "admin write slides" on slides for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.slides to anon, authenticated;
grant insert, update, delete on public.slides to authenticated;

drop policy "admin write spaces" on spaces;
create policy "admin write spaces" on spaces for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy "admin write settings" on settings;
create policy "admin write settings" on settings for update to authenticated
  using (public.is_admin());

drop policy "admin update screens" on screens;
create policy "admin update screens" on screens for update to authenticated
  using (public.is_admin());

drop policy "admin delete screens" on screens;
create policy "admin delete screens" on screens for delete to authenticated
  using (public.is_admin());

-- A device may only register itself as unclaimed.
drop policy "anon register screens" on screens;
create policy "anon register screens" on screens for insert
  with check (status = 'unclaimed');

alter publication supabase_realtime add table slides;
