-- Calendar (events + RSVPs) and The Dirty Bird Blog. Safe to re-run.

-- ============================================================
-- Writers: can publish on the blog. Moderators can always write.
-- ============================================================
alter table public.profiles add column if not exists is_writer boolean not null default false;

create or replace function private.is_writer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_writer or is_admin from public.profiles where id = auth.uid()), false);
$$;
revoke all on function private.is_writer() from public;
grant execute on function private.is_writer() to anon, authenticated;

create or replace function public.admin_set_writer(target uuid, writer boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update profiles set is_writer = writer where id = target;
end;
$$;
revoke all on function public.admin_set_writer(uuid, boolean) from public, anon;
grant execute on function public.admin_set_writer(uuid, boolean) to authenticated;

drop function if exists public.my_status();
create function public.my_status()
returns table (is_member boolean, is_admin boolean, display_name text, is_local boolean, is_writer boolean)
language sql stable security definer set search_path = public as $$
  select p.is_member or p.is_admin, p.is_admin, p.display_name, p.is_local or p.is_admin, p.is_writer or p.is_admin
  from profiles p where p.id = auth.uid();
$$;
revoke all on function public.my_status() from public, anon;
grant execute on function public.my_status() to authenticated;

-- ============================================================
-- Events. Read only through list_events(), which hides what each person may not see:
--   audience 'public'  = everyone, 'members' = club members, 'local' = local members + mods
--   location: private home = local members + mods only; otherwise anyone who can see the event
--   link (e.g. Zoom): signed-in people who can see the event
-- ============================================================
create table if not exists public.events (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 2 and 120),
  kind text not null default 'meetup' check (kind in ('meetup', 'zoom', 'other')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  details text check (char_length(details) <= 2000),
  location text check (char_length(location) <= 200),
  location_private boolean not null default true,
  link text check (char_length(link) <= 500),
  audience text not null default 'members' check (audience in ('public', 'members', 'local')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists events_starts on public.events (starts_at);
alter table public.events enable row level security; -- no policies: access only via the functions below

create or replace function private.can_see_audience(aud text) returns boolean
language sql stable security definer set search_path = public as $$
  select case aud when 'public' then true when 'members' then private.is_member() when 'local' then private.is_local() else false end;
$$;
create or replace function private.event_visible(eid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from events e where e.id = eid and private.can_see_audience(e.audience));
$$;
revoke all on function private.can_see_audience(text) from public;
revoke all on function private.event_visible(bigint) from public;
grant execute on function private.can_see_audience(text) to anon, authenticated;
grant execute on function private.event_visible(bigint) to anon, authenticated;

create table if not exists public.event_rsvps (
  event_id bigint not null references public.events (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.event_rsvps enable row level security;
drop policy if exists "own event rsvps read" on public.event_rsvps;
create policy "own event rsvps read" on public.event_rsvps for select to authenticated using (user_id = auth.uid());
drop policy if exists "rsvp to visible events" on public.event_rsvps;
create policy "rsvp to visible events" on public.event_rsvps for insert to authenticated
  with check (user_id = auth.uid() and private.event_visible(event_id));
drop policy if exists "cancel own rsvp" on public.event_rsvps;
create policy "cancel own rsvp" on public.event_rsvps for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.event_rsvps to authenticated;

create or replace function public.list_events(from_ts timestamptz, to_ts timestamptz)
returns table (id bigint, title text, kind text, starts_at timestamptz, ends_at timestamptz, details text,
  location text, location_private boolean, link text, audience text,
  can_see_location boolean, can_see_link boolean, going bigint, i_am_going boolean)
language sql stable security definer set search_path = public as $$
  select e.id, e.title, e.kind, e.starts_at, e.ends_at, e.details,
    case when x.loc_ok then e.location end, e.location_private,
    case when x.link_ok then e.link end, e.audience, x.loc_ok, x.link_ok,
    (select count(*) from event_rsvps r where r.event_id = e.id),
    exists (select 1 from event_rsvps r where r.event_id = e.id and r.user_id = auth.uid())
  from events e,
    lateral (select (private.is_local() or (not e.location_private)) as loc_ok,
                    (auth.uid() is not null) as link_ok) x
  where private.can_see_audience(e.audience) and e.starts_at >= from_ts and e.starts_at < to_ts
  order by e.starts_at
  limit 300;
$$;
revoke all on function public.list_events(timestamptz, timestamptz) from public;
grant execute on function public.list_events(timestamptz, timestamptz) to anon, authenticated;

create or replace function public.admin_save_event(p_id bigint, p_title text, p_kind text, p_starts timestamptz, p_ends timestamptz,
  p_details text, p_location text, p_location_private boolean, p_link text, p_audience text) returns bigint
language plpgsql security definer set search_path = public as $$
declare new_id bigint;
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  if p_link is not null and trim(p_link) <> '' and trim(p_link) !~* '^https://' then raise exception 'Links must start with https://'; end if;
  if p_id is null then
    insert into events (title, kind, starts_at, ends_at, details, location, location_private, link, audience)
    values (trim(p_title), p_kind, p_starts, p_ends, nullif(trim(p_details), ''), nullif(trim(p_location), ''), coalesce(p_location_private, true), nullif(trim(p_link), ''), p_audience)
    returning id into new_id;
    return new_id;
  end if;
  update events set title = trim(p_title), kind = p_kind, starts_at = p_starts, ends_at = p_ends, details = nullif(trim(p_details), ''),
    location = nullif(trim(p_location), ''), location_private = coalesce(p_location_private, true), link = nullif(trim(p_link), ''), audience = p_audience
  where id = p_id;
  return p_id;
end;
$$;
create or replace function public.admin_delete_event(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  delete from events where id = p_id;
end;
$$;
revoke all on function public.admin_save_event(bigint, text, text, timestamptz, timestamptz, text, text, boolean, text, text) from public, anon;
revoke all on function public.admin_delete_event(bigint) from public, anon;
grant execute on function public.admin_save_event(bigint, text, text, timestamptz, timestamptz, text, text, boolean, text, text) to authenticated;
grant execute on function public.admin_delete_event(bigint) to authenticated;

-- ============================================================
-- The Dirty Bird Blog. Published posts are public; drafts only for their author and mods.
-- ============================================================
create table if not exists public.blog_posts (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  author_name text,
  kind text not null default 'post' check (kind in ('post', 'review')),
  title text not null check (char_length(title) between 2 and 160),
  body text not null check (char_length(body) between 1 and 20000),
  book_key text check (char_length(book_key) <= 80),
  book_title text check (char_length(book_title) <= 200),
  book_author text check (char_length(book_author) <= 120),
  rating smallint check (rating between 1 and 5),
  spice smallint check (spice between 0 and 5),
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists blog_published on public.blog_posts (published, published_at desc);

create or replace function private.blog_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.author_name := (select display_name from profiles where id = new.author_id);
  new.updated_at := now();
  if new.published and new.published_at is null then new.published_at := now(); end if;
  if not new.published then new.published_at := null; end if;
  if tg_op = 'UPDATE' then new.author_id := old.author_id; new.created_at := old.created_at; end if;
  return new;
end;
$$;
drop trigger if exists blog_stamp on public.blog_posts;
create trigger blog_stamp before insert or update on public.blog_posts for each row execute function private.blog_stamp();

alter table public.blog_posts enable row level security;
drop policy if exists "read published or own" on public.blog_posts;
create policy "read published or own" on public.blog_posts for select to anon, authenticated
  using (published or author_id = auth.uid() or private.is_admin());
drop policy if exists "writers create" on public.blog_posts;
create policy "writers create" on public.blog_posts for insert to authenticated
  with check (author_id = auth.uid() and private.is_writer());
drop policy if exists "authors and mods edit" on public.blog_posts;
create policy "authors and mods edit" on public.blog_posts for update to authenticated
  using ((author_id = auth.uid() and private.is_writer()) or private.is_admin())
  with check ((author_id = auth.uid() and private.is_writer()) or private.is_admin());
drop policy if exists "authors and mods delete" on public.blog_posts;
create policy "authors and mods delete" on public.blog_posts for delete to authenticated
  using ((author_id = auth.uid() and private.is_writer()) or private.is_admin());
grant select on public.blog_posts to anon, authenticated;
grant insert, update, delete on public.blog_posts to authenticated;
grant usage on all sequences in schema public to authenticated;
