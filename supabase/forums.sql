-- ============================================================
-- Forums & threads.
-- Moderators create forums; members start threads and reply.
-- Members can ask for a new forum; a moderator approves or declines.
-- Everyone must agree to the community rules before posting or asking.
-- Run after setup.sql.
-- ============================================================

-- Community rules (editable by moderators) and who has agreed to them.
alter table public.club_settings add column if not exists community_rules text;
update public.club_settings set community_rules = coalesce(community_rules,
'1. Be kind. No harassment, hate, bullying or personal attacks — disagree about books, not people.
2. Mark spoilers. Tick "Contains spoilers" for plot twists and endings, and keep spoilers out of thread titles.
3. Protect privacy. Never share addresses, phone numbers, last names or screenshots of members without their OK — what''s said in the club stays in the club.
4. Keep the spice on the page. Talk about spicy books all you like, but no explicit images.
5. No piracy. No links to free copies of books or files that weren''t bought legally.
6. No spam or selling without a moderator''s OK, including your own books or shops.
7. Stay on topic. Post threads in the forum they fit; moderators may lock, move or remove threads.
8. Moderators have the final say. Breaking the rules can get posts removed and, for repeat issues, access to the community removed.');

alter table public.profiles add column if not exists rules_accepted_at timestamptz;

create or replace function public.get_rules() returns text
language sql stable security definer set search_path = public as $$
  select community_rules from club_settings order by id limit 1;
$$;

create or replace function public.accept_rules() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  update profiles set rules_accepted_at = now() where id = auth.uid();
end;
$$;

create or replace function public.admin_set_rules(p_rules text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Moderators only.'; end if;
  if char_length(trim(coalesce(p_rules, ''))) < 20 then raise exception 'The rules are too short.'; end if;
  if char_length(p_rules) > 5000 then raise exception 'The rules are too long (5,000 characters max).'; end if;
  update club_settings set community_rules = trim(p_rules);
end;
$$;

create or replace function private.rules_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select rules_accepted_at is not null from profiles where id = auth.uid()), false);
$$;

-- ------------------------------------------------------------
-- Forums
-- ------------------------------------------------------------
create table if not exists public.forums (
  id bigint generated always as identity primary key,
  room text not null check (room in ('club', 'lounge')),
  name text not null check (char_length(name) between 2 and 60),
  description text check (char_length(description) <= 200),
  sort int not null default 100,
  archived boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.forums enable row level security;

create or replace function private.can_read_room(p_room text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_room = 'lounge' then true when p_room = 'club' then private.is_member() else false end;
$$;
create or replace function private.forum_readable(p_forum bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from forums f where f.id = p_forum and private.can_read_room(f.room) and (not f.archived or private.is_admin()));
$$;

drop policy if exists "read forums" on public.forums;
create policy "read forums" on public.forums for select to anon, authenticated
  using (private.can_read_room(room) and (not archived or private.is_admin()));

-- ------------------------------------------------------------
-- Threads and replies
-- ------------------------------------------------------------
create table if not exists public.threads (
  id bigint generated always as identity primary key,
  forum_id bigint not null references public.forums (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 1 and 4000),
  spoiler boolean not null default false,
  book_key text check (char_length(book_key) <= 80),
  book_title text check (char_length(book_title) <= 200),
  pinned boolean not null default false,
  locked boolean not null default false,
  hidden boolean not null default false,
  reply_count int not null default 0,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists threads_forum_activity on public.threads (forum_id, pinned desc, last_activity_at desc);
create index if not exists threads_book on public.threads (book_key);
alter table public.threads enable row level security;

drop policy if exists "read threads" on public.threads;
create policy "read threads" on public.threads for select to anon, authenticated
  using (private.forum_readable(forum_id) and (not hidden or private.is_admin() or author_id = auth.uid()));
drop policy if exists "delete own thread or mod" on public.threads;
create policy "delete own thread or mod" on public.threads for delete to authenticated
  using (author_id = auth.uid() or private.is_admin());

create table if not exists public.thread_replies (
  id bigint generated always as identity primary key,
  thread_id bigint not null references public.threads (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  spoiler boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists replies_thread on public.thread_replies (thread_id, created_at);
alter table public.thread_replies enable row level security;

create or replace function private.thread_readable(p_thread bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from threads t where t.id = p_thread and private.forum_readable(t.forum_id)
                 and (not t.hidden or private.is_admin() or t.author_id = auth.uid()));
$$;

drop policy if exists "read replies" on public.thread_replies;
create policy "read replies" on public.thread_replies for select to anon, authenticated
  using (private.thread_readable(thread_id) and (not hidden or private.is_admin() or author_id = auth.uid()));
drop policy if exists "delete own reply or mod" on public.thread_replies;
create policy "delete own reply or mod" on public.thread_replies for delete to authenticated
  using (author_id = auth.uid() or private.is_admin());

-- Keep reply counts and "last activity" current.
create or replace function private.reply_stats() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update threads set reply_count = reply_count + 1, last_activity_at = new.created_at where id = new.thread_id;
  elsif tg_op = 'DELETE' then
    update threads set reply_count = greatest(reply_count - 1, 0) where id = old.thread_id;
  end if;
  return null;
end;
$$;
drop trigger if exists replies_stats on public.thread_replies;
create trigger replies_stats after insert or delete on public.thread_replies
  for each row execute function private.reply_stats();

-- Start a thread. Rules must be accepted; club forums need membership; locked/archived forums refuse.
create or replace function public.create_thread(p_forum bigint, p_title text, p_body text, p_spoiler boolean default false,
  p_book_key text default null, p_book_title text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare f forums; new_id bigint;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if not private.rules_ok() then raise exception 'Please read and agree to the community rules first.'; end if;
  select * into f from forums where id = p_forum;
  if f.id is null or f.archived or not private.can_read_room(f.room) then raise exception 'That forum isn''t open to you.'; end if;
  if char_length(trim(coalesce(p_title, ''))) < 3 then raise exception 'Give your thread a title (3 characters or more).'; end if;
  if char_length(trim(coalesce(p_body, ''))) < 1 then raise exception 'Write something to start the conversation.'; end if;
  if (select count(*) from threads where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You''ve started a lot of threads in the last hour. Please try again a bit later.';
  end if;
  insert into threads (forum_id, title, body, spoiler, book_key, book_title)
  values (p_forum, trim(p_title), trim(p_body), coalesce(p_spoiler, false), nullif(trim(coalesce(p_book_key, '')), ''), nullif(trim(coalesce(p_book_title, '')), ''))
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.reply_thread(p_thread bigint, p_body text, p_spoiler boolean default false) returns bigint
language plpgsql security definer set search_path = public as $$
declare t threads; new_id bigint;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if not private.rules_ok() then raise exception 'Please read and agree to the community rules first.'; end if;
  select * into t from threads where id = p_thread;
  if t.id is null or not private.thread_readable(p_thread) then raise exception 'That thread isn''t open to you.'; end if;
  if (select archived from forums where id = t.forum_id) then raise exception 'This forum is closed.'; end if;
  if t.locked and not private.is_admin() then raise exception 'This thread is locked.'; end if;
  if t.hidden and not private.is_admin() then raise exception 'This thread is under review.'; end if;
  if char_length(trim(coalesce(p_body, ''))) < 1 then raise exception 'Write a reply first.'; end if;
  if (select count(*) from thread_replies where author_id = auth.uid() and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'Slow down a little — try again in a few minutes.';
  end if;
  insert into thread_replies (thread_id, body, spoiler) values (p_thread, trim(p_body), coalesce(p_spoiler, false)) returning id into new_id;
  return new_id;
end;
$$;

-- Thread list for a forum, with author names and the book link.
create or replace function public.forum_threads(p_forum bigint)
returns table (id bigint, title text, author_id uuid, author_name text, spoiler boolean, book_key text, book_title text,
  pinned boolean, locked boolean, hidden boolean, reply_count int, last_activity_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.title, t.author_id, p.display_name, t.spoiler, t.book_key, t.book_title, t.pinned, t.locked, t.hidden,
         t.reply_count, t.last_activity_at, t.created_at
  from threads t join profiles p on p.id = t.author_id
  where t.forum_id = p_forum and private.forum_readable(p_forum)
    and (not t.hidden or private.is_admin() or t.author_id = auth.uid())
    and not exists (select 1 from blocks b where b.blocker_id = auth.uid() and b.blocked_id = t.author_id)
  order by t.pinned desc, t.last_activity_at desc
  limit 200;
$$;

-- One thread with its forum, and its replies (blocked readers left out).
create or replace function public.thread_detail(p_thread bigint)
returns table (id bigint, forum_id bigint, forum_name text, room text, title text, body text, author_id uuid, author_name text,
  spoiler boolean, book_key text, book_title text, pinned boolean, locked boolean, hidden boolean, reply_count int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.forum_id, f.name, f.room, t.title, t.body, t.author_id, p.display_name, t.spoiler, t.book_key, t.book_title,
         t.pinned, t.locked, t.hidden, t.reply_count, t.created_at
  from threads t join forums f on f.id = t.forum_id join profiles p on p.id = t.author_id
  where t.id = p_thread and private.thread_readable(p_thread);
$$;

create or replace function public.thread_reply_list(p_thread bigint)
returns table (id bigint, author_id uuid, author_name text, body text, spoiler boolean, hidden boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select x.id, x.author_id, p.display_name, x.body, x.spoiler, x.hidden, x.created_at
  from thread_replies x join profiles p on p.id = x.author_id
  where x.thread_id = p_thread and private.thread_readable(p_thread)
    and (not x.hidden or private.is_admin() or x.author_id = auth.uid())
    and not exists (select 1 from blocks b where b.blocker_id = auth.uid() and b.blocked_id = x.author_id)
  order by x.created_at limit 500;
$$;

-- Threads about a book, across every forum this reader can see.
create or replace function public.book_threads(p_key text, p_title text default null)
returns table (id bigint, title text, forum_name text, room text, reply_count int, last_activity_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.title, f.name, f.room, t.reply_count, t.last_activity_at
  from threads t join forums f on f.id = t.forum_id
  where (t.book_key = p_key or (p_title is not null and lower(t.book_title) = lower(p_title)))
    and private.forum_readable(t.forum_id) and not t.hidden
  order by t.last_activity_at desc limit 20;
$$;

-- ------------------------------------------------------------
-- Moderator tools
-- ------------------------------------------------------------
create or replace function public.admin_save_forum(p_id bigint, p_room text, p_name text, p_description text, p_sort int default 100)
returns bigint language plpgsql security definer set search_path = public as $$
declare out_id bigint;
begin
  if not private.is_admin() then raise exception 'Moderators only.'; end if;
  if p_room not in ('club', 'lounge') then raise exception 'Choose Club members or Open lounge.'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Give the forum a name.'; end if;
  if p_id is null then
    insert into forums (room, name, description, sort, created_by)
    values (p_room, trim(p_name), nullif(trim(coalesce(p_description, '')), ''), coalesce(p_sort, 100), auth.uid()) returning id into out_id;
  else
    update forums set room = p_room, name = trim(p_name), description = nullif(trim(coalesce(p_description, '')), ''), sort = coalesce(p_sort, sort)
    where id = p_id returning id into out_id;
  end if;
  return out_id;
end;
$$;

create or replace function public.admin_archive_forum(p_id bigint, p_archived boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Moderators only.'; end if;
  update forums set archived = coalesce(p_archived, true) where id = p_id;
end;
$$;

create or replace function public.admin_thread_flags(p_thread bigint, p_pinned boolean default null, p_locked boolean default null,
  p_hidden boolean default null, p_forum bigint default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Moderators only.'; end if;
  if p_forum is not null and not exists (select 1 from forums where id = p_forum) then raise exception 'That forum doesn''t exist.'; end if;
  update threads set pinned = coalesce(p_pinned, pinned), locked = coalesce(p_locked, locked),
                     hidden = coalesce(p_hidden, hidden), forum_id = coalesce(p_forum, forum_id)
  where id = p_thread;
  if p_hidden = false then update reports set resolved = true where thread_id = p_thread; end if;
end;
$$;

create or replace function public.admin_hide_reply(p_reply bigint, p_hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Moderators only.'; end if;
  update thread_replies set hidden = p_hidden where id = p_reply;
  if p_hidden = false then update reports set resolved = true where reply_id = p_reply; end if;
end;
$$;

-- ------------------------------------------------------------
-- Forum requests from members
-- ------------------------------------------------------------
create table if not exists public.forum_requests (
  id bigint generated always as identity primary key,
  requester_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  room text not null check (room in ('club', 'lounge')),
  name text not null check (char_length(name) between 2 and 60),
  description text check (char_length(description) <= 200),
  reason text check (char_length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  mod_note text check (char_length(mod_note) <= 300),
  forum_id bigint references public.forums (id) on delete set null,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.forum_requests enable row level security;
drop policy if exists "see own or mod" on public.forum_requests;
create policy "see own or mod" on public.forum_requests for select to authenticated
  using (requester_id = auth.uid() or private.is_admin());

create or replace function public.request_forum(p_room text, p_name text, p_description text, p_reason text) returns bigint
language plpgsql security definer set search_path = public as $$
declare new_id bigint;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if not private.rules_ok() then raise exception 'Please read and agree to the community rules first.'; end if;
  if p_room not in ('club', 'lounge') then raise exception 'Choose Club members or Open lounge.'; end if;
  if p_room = 'club' and not private.is_member() then raise exception 'Only club members can ask for a club forum.'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Give the forum a name.'; end if;
  if (select count(*) from forum_requests where requester_id = auth.uid() and status = 'pending') >= 3 then
    raise exception 'You already have 3 requests waiting. A moderator will get to them soon.';
  end if;
  insert into forum_requests (room, name, description, reason)
  values (p_room, trim(p_name), nullif(trim(coalesce(p_description, '')), ''), nullif(trim(coalesce(p_reason, '')), ''))
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.admin_decide_forum_request(p_id bigint, p_approve boolean, p_note text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare r forum_requests; fid bigint;
begin
  if not private.is_admin() then raise exception 'Moderators only.'; end if;
  select * into r from forum_requests where id = p_id;
  if r.id is null then raise exception 'Request not found.'; end if;
  if r.status <> 'pending' then raise exception 'That request was already decided.'; end if;
  if p_approve then
    insert into forums (room, name, description, created_by) values (r.room, r.name, r.description, r.requester_id) returning id into fid;
  end if;
  update forum_requests set status = case when p_approve then 'approved' else 'declined' end, forum_id = fid,
    mod_note = nullif(trim(coalesce(p_note, '')), ''), decided_by = auth.uid(), decided_at = now()
  where id = p_id;
  return fid;
end;
$$;

-- ------------------------------------------------------------
-- Reports now cover threads and replies too (3 reports hides it until a moderator looks).
-- ------------------------------------------------------------
alter table public.reports alter column post_id drop not null;
alter table public.reports add column if not exists thread_id bigint references public.threads (id) on delete cascade;
alter table public.reports add column if not exists reply_id bigint references public.thread_replies (id) on delete cascade;
alter table public.reports drop constraint if exists reports_one_target;
alter table public.reports add constraint reports_one_target
  check (num_nonnulls(post_id, thread_id, reply_id) = 1);
create unique index if not exists reports_thread_once on public.reports (thread_id, reporter_id) where thread_id is not null;
create unique index if not exists reports_reply_once on public.reports (reply_id, reporter_id) where reply_id is not null;

create or replace function public.auto_hide_reported() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.post_id is not null and (select count(*) from reports where post_id = new.post_id and not resolved) >= 3 then
    update posts set hidden = true where id = new.post_id;
  end if;
  if new.thread_id is not null and (select count(*) from reports where thread_id = new.thread_id and not resolved) >= 3 then
    update threads set hidden = true where id = new.thread_id;
  end if;
  if new.reply_id is not null and (select count(*) from reports where reply_id = new.reply_id and not resolved) >= 3 then
    update thread_replies set hidden = true where id = new.reply_id;
  end if;
  return new;
end;
$$;

-- Moderator queue: everything reported and not yet resolved.
create or replace function public.admin_report_queue()
returns table (kind text, target_id bigint, thread_id bigint, title text, body text, author_name text, room text,
  forum_name text, hidden boolean, reports bigint, reasons text)
language sql stable security definer set search_path = public as $$
  select 'thread', t.id, t.id, t.title, t.body, p.display_name, f.room, f.name, t.hidden, count(*), string_agg(distinct r.reason, ' · ')
  from reports r join threads t on t.id = r.thread_id join forums f on f.id = t.forum_id join profiles p on p.id = t.author_id
  where not r.resolved and private.is_admin() group by t.id, p.display_name, f.room, f.name
  union all
  select 'reply', x.id, x.thread_id, t.title, x.body, p.display_name, f.room, f.name, x.hidden, count(*), string_agg(distinct r.reason, ' · ')
  from reports r join thread_replies x on x.id = r.reply_id join threads t on t.id = x.thread_id join forums f on f.id = t.forum_id
       join profiles p on p.id = x.author_id
  where not r.resolved and private.is_admin() group by x.id, t.title, p.display_name, f.room, f.name;
$$;

-- ------------------------------------------------------------
-- Grants (Supabase doesn't add these on its own)
-- ------------------------------------------------------------
grant select on public.forums, public.threads, public.thread_replies to anon, authenticated;
grant delete on public.threads, public.thread_replies to authenticated;
grant select on public.forum_requests to authenticated;
revoke insert, update on public.forums, public.threads, public.thread_replies, public.forum_requests from anon, authenticated;
revoke all on function private.rules_ok(), private.can_read_room(text), private.forum_readable(bigint), private.thread_readable(bigint), private.reply_stats() from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.rules_ok(), private.can_read_room(text), private.forum_readable(bigint), private.thread_readable(bigint) to anon, authenticated;
revoke all on function public.accept_rules(), public.admin_set_rules(text), public.create_thread(bigint, text, text, boolean, text, text),
  public.reply_thread(bigint, text, boolean), public.admin_save_forum(bigint, text, text, text, int), public.admin_archive_forum(bigint, boolean),
  public.admin_thread_flags(bigint, boolean, boolean, boolean, bigint), public.admin_hide_reply(bigint, boolean),
  public.request_forum(text, text, text, text), public.admin_decide_forum_request(bigint, boolean, text), public.admin_report_queue() from public, anon;
grant execute on function public.accept_rules(), public.admin_set_rules(text), public.create_thread(bigint, text, text, boolean, text, text),
  public.reply_thread(bigint, text, boolean), public.admin_save_forum(bigint, text, text, text, int), public.admin_archive_forum(bigint, boolean),
  public.admin_thread_flags(bigint, boolean, boolean, boolean, bigint), public.admin_hide_reply(bigint, boolean),
  public.request_forum(text, text, text, text), public.admin_decide_forum_request(bigint, boolean, text), public.admin_report_queue() to authenticated;
grant execute on function public.get_rules(), public.forum_threads(bigint), public.book_threads(text, text), public.thread_detail(bigint), public.thread_reply_list(bigint) to anon, authenticated;

-- ------------------------------------------------------------
-- Starter forums (moderators can rename, reorder or close these)
-- ------------------------------------------------------------
insert into public.forums (room, name, description, sort)
select * from (values
  ('club', 'Current Read', 'This month''s pick. Mark spoilers until after the meetup.', 10),
  ('club', 'Meetup Planning', 'Rides, potluck, themes and who''s bringing the wine.', 20),
  ('club', 'Book Recs & Wishlist', 'What should the club read next?', 30),
  ('club', 'Spicy Talk', 'Favorite scenes, book boyfriends and hot takes.', 40),
  ('club', 'Off Topic', 'Everything that isn''t books.', 90),
  ('lounge', 'Introduce Yourself', 'Say hi and tell us what you love to read.', 10),
  ('lounge', 'What Are You Reading?', 'Share your current read and how it''s going.', 20),
  ('lounge', 'Book Recs', 'Ask for recommendations or share favorites.', 30),
  ('lounge', 'Spicy Talk', 'Spice levels, tropes and favorite couples.', 40),
  ('lounge', 'Off Topic', 'Everything that isn''t books.', 90)
) v(room, name, description, sort)
where not exists (select 1 from public.forums);
