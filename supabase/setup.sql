-- Read Between the Wines — database setup
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run again: it only creates what's missing and replaces functions/policies.

-- ============================================================
-- Profiles (one per account). Created automatically at sign-up.
-- Sign-up is refused unless the person gives a birthdate showing they're 21+.
-- The birthdate itself is NOT stored, only the fact that it was checked.
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  is_member boolean not null default false,   -- Read Between the Wines club member
  is_admin boolean not null default false,    -- can moderate and manage members
  age_verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bdate date;
  dname text;
begin
  begin
    bdate := (new.raw_user_meta_data ->> 'birthdate')::date;
  exception when others then
    bdate := null;
  end;
  if bdate is null or bdate > (current_date - interval '21 years') then
    raise exception 'You must be 21 or older to join.';
  end if;
  dname := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)), 40);
  if char_length(dname) < 2 then dname := dname || '_reader'; end if;
  insert into public.profiles (id, display_name) values (new.id, dname);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helpers used by the security rules below (private schema = not callable through the API).
create schema if not exists private;
create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_member or is_admin from public.profiles where id = auth.uid()), false);
$$;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

alter table public.profiles enable row level security;
drop policy if exists "profiles readable by signed-in readers" on public.profiles;
create policy "profiles readable by signed-in readers" on public.profiles
  for select to authenticated using (true);
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- People can only change their display name. Member/admin flags are set by admins via functions.
revoke update on public.profiles from authenticated, anon;
grant update (display_name) on public.profiles to authenticated;

-- ============================================================
-- Club invite code: members type it in to join the members-only area.
-- Nobody can read it directly; only admins can set it.
-- ============================================================
create table if not exists public.club_settings (
  id int primary key default 1 check (id = 1),
  invite_code text not null default 'change-me-' || substr(md5(random()::text), 1, 6)
);
insert into public.club_settings (id) values (1) on conflict (id) do nothing;
alter table public.club_settings enable row level security; -- no policies = no direct access

create or replace function public.join_club(code text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from club_settings where id = 1 and lower(trim(invite_code)) = lower(trim(code))) then
    update profiles set is_member = true where id = auth.uid();
    return true;
  end if;
  return false;
end;
$$;

create or replace function public.admin_set_invite_code(code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  if char_length(trim(code)) < 4 then raise exception 'Use at least 4 characters.'; end if;
  update club_settings set invite_code = trim(code) where id = 1;
end;
$$;
create or replace function public.admin_get_invite_code() returns text
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  return (select invite_code from club_settings where id = 1);
end;
$$;
create or replace function public.admin_set_member(target uuid, member boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update profiles set is_member = member where id = target;
end;
$$;

-- ============================================================
-- Community posts. 'lounge' = everyone, 'club' = members only.
-- ============================================================
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  room text not null check (room in ('club', 'lounge')),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  spoiler boolean not null default false,
  book_key text,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists posts_room_created on public.posts (room, created_at desc);
alter table public.posts enable row level security;

drop policy if exists "read lounge" on public.posts;
create policy "read lounge" on public.posts for select to anon, authenticated
  using (room = 'lounge' and (not hidden or private.is_admin() or author_id = auth.uid()));
drop policy if exists "read club" on public.posts;
create policy "read club" on public.posts for select to authenticated
  using (room = 'club' and private.is_member() and (not hidden or private.is_admin() or author_id = auth.uid()));
drop policy if exists "write posts" on public.posts;
create policy "write posts" on public.posts for insert to authenticated
  with check (author_id = auth.uid() and hidden = false and (room = 'lounge' or private.is_member()));
drop policy if exists "delete own or admin" on public.posts;
create policy "delete own or admin" on public.posts for delete to authenticated
  using (author_id = auth.uid() or private.is_admin());
drop policy if exists "admins moderate" on public.posts;
create policy "admins moderate" on public.posts for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
revoke update on public.posts from authenticated, anon;
grant update (hidden) on public.posts to authenticated;

-- ============================================================
-- Reports. A post is hidden automatically after 3 reports, pending admin review.
-- ============================================================
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text check (char_length(reason) <= 300),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (post_id, reporter_id)
);
alter table public.reports enable row level security;
drop policy if exists "file a report" on public.reports;
create policy "file a report" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and resolved = false);
drop policy if exists "admins read reports" on public.reports;
create policy "admins read reports" on public.reports for select to authenticated
  using (private.is_admin() or reporter_id = auth.uid());
drop policy if exists "admins resolve reports" on public.reports;
create policy "admins resolve reports" on public.reports for update to authenticated
  using (private.is_admin()) with check (private.is_admin());

create or replace function public.auto_hide_reported() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from reports where post_id = new.post_id and not resolved) >= 3 then
    update posts set hidden = true where id = new.post_id;
  end if;
  return new;
end;
$$;
drop trigger if exists reports_auto_hide on public.reports;
create trigger reports_auto_hide after insert on public.reports
  for each row execute function public.auto_hide_reported();

-- ============================================================
-- Blocks: hide another reader's posts from yourself.
-- ============================================================
create table if not exists public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
alter table public.blocks enable row level security;
drop policy if exists "own blocks" on public.blocks;
create policy "own blocks" on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- ============================================================
-- Shelves: saved books, synced across devices.
-- book_key is the app's book id, or 'gb:<id>' for full-library books.
-- ============================================================
create table if not exists public.shelves (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  book_key text not null check (char_length(book_key) <= 80),
  meta jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, book_key)
);
alter table public.shelves enable row level security;
drop policy if exists "own shelf" on public.shelves;
create policy "own shelf" on public.shelves for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================
-- Trope votes: readers say which tropes fit a book. Totals are public.
-- ============================================================
create table if not exists public.trope_votes (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  book_key text not null check (char_length(book_key) <= 80),
  trope text not null check (char_length(trope) <= 40),
  created_at timestamptz not null default now(),
  primary key (user_id, book_key, trope)
);
alter table public.trope_votes enable row level security;
drop policy if exists "own votes" on public.trope_votes;
create policy "own votes" on public.trope_votes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.trope_tally(key text)
returns table (trope text, votes bigint)
language sql stable security definer set search_path = public as $$
  select trope, count(*) from trope_votes where book_key = key group by trope order by count(*) desc, trope;
$$;

-- ============================================================
-- RSVPs for club meetups.
-- ============================================================
create table if not exists public.rsvps (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  event_key text not null check (char_length(event_key) <= 80),
  created_at timestamptz not null default now(),
  primary key (user_id, event_key)
);
alter table public.rsvps enable row level security;
drop policy if exists "own rsvps" on public.rsvps;
create policy "own rsvps" on public.rsvps for all to authenticated
  using (user_id = auth.uid() and private.is_member()) with check (user_id = auth.uid() and private.is_member());
drop policy if exists "admins see rsvps" on public.rsvps;
create policy "admins see rsvps" on public.rsvps for select to authenticated using (private.is_admin());

create or replace function public.rsvp_count(key text) returns bigint
language sql stable security definer set search_path = public as $$
  select count(*) from rsvps where event_key = key;
$$;

-- Who may call what.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.auto_hide_reported() from public, anon, authenticated;
grant execute on function public.trope_tally(text) to anon, authenticated;
grant execute on function public.rsvp_count(text) to anon, authenticated;
grant execute on function public.join_club(text) to authenticated;
grant execute on function public.admin_set_invite_code(text) to authenticated;
grant execute on function public.admin_get_invite_code() to authenticated;
grant execute on function public.admin_set_member(uuid, boolean) to authenticated;
revoke execute on function public.join_club(text) from public, anon;
revoke execute on function public.admin_set_invite_code(text) from public, anon;
revoke execute on function public.admin_get_invite_code() from public, anon;
revoke execute on function public.admin_set_member(uuid, boolean) from public, anon;

-- ============================================================
-- Role helpers live in a private schema (not exposed through the API).
-- ============================================================
create schema if not exists private;
grant usage on schema private to anon, authenticated;
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'is_member') then
    alter function private.is_member() set schema private;
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'is_admin') then
    alter function private.is_admin() set schema private;
  end if;
end $$;
alter function private.is_member() set search_path = public;
alter function private.is_admin() set search_path = public;
revoke all on function private.is_member() from public;
revoke all on function private.is_admin() from public;
grant execute on function private.is_member() to anon, authenticated;
grant execute on function private.is_admin() to anon, authenticated;

create or replace function public.admin_set_invite_code(code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  if char_length(trim(code)) < 4 then raise exception 'Use at least 4 characters.'; end if;
  update club_settings set invite_code = trim(code) where id = 1;
end;
$$;
create or replace function public.admin_get_invite_code() returns text
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  return (select invite_code from club_settings where id = 1);
end;
$$;
create or replace function public.admin_set_member(target uuid, member boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update profiles set is_member = member where id = target;
end;
$$;

create or replace function public.my_status() returns table (is_member boolean, is_admin boolean, display_name text)
language sql stable security definer set search_path = public as $$
  select p.is_member or p.is_admin, p.is_admin, p.display_name from profiles p where p.id = auth.uid();
$$;
revoke all on function public.my_status() from public, anon;
grant execute on function public.my_status() to authenticated;

-- Table access (Supabase projects don't grant this automatically). Row rules above still apply.
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select on public.posts to anon, authenticated;
grant insert, delete on public.posts to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select, insert, update, delete on public.shelves to authenticated;
grant select, insert, delete on public.trope_votes to authenticated;
grant select, insert, delete on public.rsvps to authenticated;
grant usage on all sequences in schema public to authenticated;

-- Account deletion from inside the app (required by the App Store). Everything the person owns is removed with it.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Moderators can promote or demote other moderators (the club always keeps at least one).
create or replace function public.admin_set_moderator(target uuid, moderator boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  if not moderator and (select count(*) from profiles where is_admin and id <> target) = 0 then
    raise exception 'The club needs at least one moderator.';
  end if;
  update profiles set is_admin = moderator, is_member = (is_member or moderator) where id = target;
end;
$$;
revoke all on function public.admin_set_moderator(uuid, boolean) from public, anon;
grant execute on function public.admin_set_moderator(uuid, boolean) to authenticated;

-- Reading status for the bookcase: want to read / reading / read.
alter table public.shelves add column if not exists status text not null default 'want';
alter table public.shelves drop constraint if exists shelves_status_check;
alter table public.shelves add constraint shelves_status_check check (status in ('want', 'reading', 'read'));
alter table public.shelves add column if not exists finished_at timestamptz;

-- This month's pick + meetup. Everyone sees the book and date; only members see the location.
create table if not exists public.meetup (
  id int primary key default 1 check (id = 1),
  book_key text check (char_length(book_key) <= 80),
  meets_at timestamptz,
  location text check (char_length(location) <= 200),
  updated_at timestamptz not null default now()
);
insert into public.meetup (id) values (1) on conflict (id) do nothing;
alter table public.meetup enable row level security;
create or replace function public.get_meetup()
returns table (book_key text, meets_at timestamptz, location text)
language sql stable security definer set search_path = public as $$
  select m.book_key, m.meets_at, case when private.is_member() then m.location else null end
  from meetup m where m.id = 1;
$$;
revoke all on function public.get_meetup() from public;
grant execute on function public.get_meetup() to anon, authenticated;
create or replace function public.admin_set_meetup(book text, at timestamptz, place text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update meetup set book_key = nullif(trim(book), ''), meets_at = at, location = nullif(trim(place), ''), updated_at = now() where id = 1;
end;
$$;
revoke all on function public.admin_set_meetup(text, timestamptz, text) from public, anon;
grant execute on function public.admin_set_meetup(text, timestamptz, text) to authenticated;

-- Meetup themes (public), e.g. "Masquerade Night" + "Wear a mask".
alter table public.meetup add column if not exists theme text check (char_length(theme) <= 80);
alter table public.meetup add column if not exists theme_note text check (char_length(theme_note) <= 300);
drop function if exists public.get_meetup();
create function public.get_meetup()
returns table (book_key text, meets_at timestamptz, location text, theme text, theme_note text)
language sql stable security definer set search_path = public as $$
  select m.book_key, m.meets_at, case when private.is_member() then m.location else null end, m.theme, m.theme_note
  from meetup m where m.id = 1;
$$;
revoke all on function public.get_meetup() from public;
grant execute on function public.get_meetup() to anon, authenticated;
drop function if exists public.admin_set_meetup(text, timestamptz, text);
create or replace function public.admin_set_meetup(book text, at timestamptz, place text, theme_name text default null, theme_details text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update meetup set book_key = nullif(trim(book), ''), meets_at = at, location = nullif(trim(place), ''),
    theme = nullif(trim(theme_name), ''), theme_note = nullif(trim(theme_details), ''), updated_at = now() where id = 1;
end;
$$;
revoke all on function public.admin_set_meetup(text, timestamptz, text, text, text) from public, anon;
grant execute on function public.admin_set_meetup(text, timestamptz, text, text, text) to authenticated;

-- Local members (trusted, in person) vs online members. Only moderators can mark someone local.
-- Private-home meetup addresses are shown to local members and moderators only.
alter table public.profiles add column if not exists is_local boolean not null default false;
create or replace function private.is_local() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_local or is_admin from public.profiles where id = auth.uid()), false);
$$;
revoke all on function private.is_local() from public;
grant execute on function private.is_local() to anon, authenticated;
alter table public.meetup add column if not exists location_private boolean not null default true;
drop function if exists public.get_meetup();
create function public.get_meetup()
returns table (book_key text, meets_at timestamptz, location text, theme text, theme_note text, location_private boolean, can_see_location boolean)
language sql stable security definer set search_path = public as $$
  select m.book_key, m.meets_at,
    case when private.is_local() or (not m.location_private and private.is_member()) then m.location else null end,
    m.theme, m.theme_note, m.location_private,
    (private.is_local() or (not m.location_private and private.is_member()))
  from meetup m where m.id = 1;
$$;
revoke all on function public.get_meetup() from public;
grant execute on function public.get_meetup() to anon, authenticated;
drop function if exists public.admin_set_meetup(text, timestamptz, text, text, text);
create or replace function public.admin_set_meetup(book text, at timestamptz, place text, theme_name text default null, theme_details text default null, place_private boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update meetup set book_key = nullif(trim(book), ''), meets_at = at, location = nullif(trim(place), ''),
    theme = nullif(trim(theme_name), ''), theme_note = nullif(trim(theme_details), ''),
    location_private = coalesce(place_private, true), updated_at = now() where id = 1;
end;
$$;
revoke all on function public.admin_set_meetup(text, timestamptz, text, text, text, boolean) from public, anon;
grant execute on function public.admin_set_meetup(text, timestamptz, text, text, text, boolean) to authenticated;
create or replace function public.admin_set_local(target uuid, local boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update profiles set is_local = local, is_member = (is_member or local) where id = target;
end;
$$;
revoke all on function public.admin_set_local(uuid, boolean) from public, anon;
grant execute on function public.admin_set_local(uuid, boolean) to authenticated;
drop function if exists public.my_status();
create function public.my_status() returns table (is_member boolean, is_admin boolean, display_name text, is_local boolean)
language sql stable security definer set search_path = public as $$
  select p.is_member or p.is_admin, p.is_admin, p.display_name, p.is_local or p.is_admin from profiles p where p.id = auth.uid();
$$;
revoke all on function public.my_status() from public, anon;
grant execute on function public.my_status() to authenticated;
