-- Taking turns choosing the club's next read. Safe to re-run.
-- Moderators set the rotation (local members + mods only). Whoever's turn it is builds the shortlist,
-- picks directly or spins (the database draws the random result), locks in the pick, and passes the turn.

create table if not exists public.pick_rotation (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  position int not null
);
create table if not exists public.pick_round (
  id int primary key default 1 check (id = 1),
  picker_id uuid references public.profiles (id) on delete set null,
  shortlist jsonb not null default '[]'::jsonb,   -- [{title, author, book_key}]
  eliminated jsonb not null default '[]'::jsonb,  -- indexes knocked out in roulette mode
  result_index int,
  spun_at timestamptz,
  spun_by uuid references public.profiles (id) on delete set null,
  locked_title text, locked_author text, locked_book_key text, locked_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.pick_round (id) values (1) on conflict (id) do nothing;
create table if not exists public.pick_history (
  id bigint generated always as identity primary key,
  title text not null, author text, book_key text,
  picker_id uuid references public.profiles (id) on delete set null,
  picker_name text,
  picked_at timestamptz not null default now()
);
alter table public.pick_rotation enable row level security;
alter table public.pick_round enable row level security;
alter table public.pick_history enable row level security;
-- No policies: everything goes through the functions below.

create or replace function private.can_pick() returns boolean
language sql stable security definer set search_path = public as $$
  select private.is_admin() or exists (select 1 from pick_round where id = 1 and picker_id = auth.uid() and picker_id is not null);
$$;
revoke all on function private.can_pick() from public;
grant execute on function private.can_pick() to authenticated;

create or replace function public.get_pick_round() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r pick_round; nxt uuid;
begin
  if not private.is_member() then return null; end if;
  select * into r from pick_round where id = 1;
  select pr.user_id into nxt from pick_rotation pr
    where pr.position > coalesce((select position from pick_rotation where user_id = r.picker_id), -1)
    order by pr.position limit 1;
  if nxt is null then select user_id into nxt from pick_rotation order by position limit 1; end if;
  return jsonb_build_object(
    'picker_id', r.picker_id,
    'picker_name', (select display_name from profiles where id = r.picker_id),
    'is_me', r.picker_id = auth.uid(),
    'can_pick', private.can_pick(),
    'shortlist', r.shortlist, 'eliminated', r.eliminated, 'result_index', r.result_index,
    'spun_at', r.spun_at, 'spun_by_name', (select display_name from profiles where id = r.spun_by),
    'locked_title', r.locked_title, 'locked_author', r.locked_author, 'locked_book_key', r.locked_book_key, 'locked_at', r.locked_at,
    'next_name', (select display_name from profiles where id = nxt),
    'rotation', coalesce((select jsonb_agg(jsonb_build_object('user_id', pr.user_id, 'name', p.display_name) order by pr.position)
                          from pick_rotation pr join profiles p on p.id = pr.user_id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(h order by h.picked_at desc) from
                          (select title, author, book_key, picker_name, picked_at from pick_history order by picked_at desc limit 8) h), '[]'::jsonb)
  );
end;
$$;

create or replace function public.picker_set_shortlist(items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  if not private.can_pick() then raise exception 'Only the person whose turn it is can change the shortlist.'; end if;
  if (select locked_at from pick_round where id = 1) is not null then raise exception 'The pick is locked in. Unlock it first.'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 8 then raise exception 'Up to 8 books.'; end if;
  for it in select * from jsonb_array_elements(items) loop
    if coalesce(char_length(it ->> 'title'), 0) not between 1 and 120 or coalesce(char_length(it ->> 'author'), 0) > 80 or coalesce(char_length(it ->> 'book_key'), 0) > 80 then
      raise exception 'Each book needs a title (up to 120 characters).';
    end if;
  end loop;
  update pick_round set shortlist = (select coalesce(jsonb_agg(jsonb_build_object('title', trim(e ->> 'title'), 'author', nullif(trim(coalesce(e ->> 'author', '')), ''), 'book_key', nullif(e ->> 'book_key', ''))), '[]'::jsonb) from jsonb_array_elements(items) e),
    eliminated = '[]'::jsonb, result_index = null, spun_at = null, spun_by = null, updated_at = now() where id = 1;
end;
$$;

-- The database draws the result, so a spin can't be rigged from a phone.
create or replace function public.picker_spin(spin_mode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r pick_round; n int; remaining int[]; chosen int; left_after int[];
begin
  if not private.can_pick() then raise exception 'Only the person whose turn it is can spin.'; end if;
  select * into r from pick_round where id = 1 for update;
  if r.locked_at is not null then raise exception 'The pick is locked in.'; end if;
  n := jsonb_array_length(r.shortlist);
  if spin_mode not in ('pick', 'elim') then raise exception 'Unknown spin mode.'; end if;
  -- Roulette spins only among books not yet knocked out; a single spin uses the whole shortlist.
  select coalesce(array_agg(i order by i), '{}') into remaining from generate_series(0, n - 1) i
    where spin_mode = 'pick' or not (r.eliminated @> to_jsonb(i));
  if coalesce(array_length(remaining, 1), 0) < 2 then raise exception 'Add at least 2 books to spin.'; end if;
  chosen := remaining[1 + floor(random() * array_length(remaining, 1))::int];
  if spin_mode = 'elim' then
    left_after := array_remove(remaining, chosen);
    update pick_round set eliminated = eliminated || to_jsonb(chosen),
      result_index = case when array_length(left_after, 1) = 1 then left_after[1] else null end,
      spun_at = now(), spun_by = auth.uid(), updated_at = now() where id = 1;
    return jsonb_build_object('index', chosen, 'eliminated', true, 'winner', case when array_length(left_after, 1) = 1 then left_after[1] end);
  end if;
  update pick_round set eliminated = '[]'::jsonb, result_index = chosen, spun_at = now(), spun_by = auth.uid(), updated_at = now() where id = 1;
  return jsonb_build_object('index', chosen, 'eliminated', false, 'winner', chosen);
end;
$$;

create or replace function public.picker_reset_spins() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.can_pick() then raise exception 'Only the person whose turn it is can do that.'; end if;
  update pick_round set eliminated = '[]'::jsonb, result_index = null, spun_at = null, spun_by = null, updated_at = now() where id = 1 and locked_at is null;
end;
$$;

create or replace function public.picker_lock(idx int) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  if not private.can_pick() then raise exception 'Only the person whose turn it is can lock in the pick.'; end if;
  select shortlist -> idx into it from pick_round where id = 1;
  if it is null then raise exception 'That book is not on the shortlist.'; end if;
  update pick_round set locked_title = it ->> 'title', locked_author = it ->> 'author', locked_book_key = it ->> 'book_key', locked_at = now(), updated_at = now() where id = 1;
end;
$$;
create or replace function public.picker_unlock() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.can_pick() then raise exception 'Only the person whose turn it is can do that.'; end if;
  update pick_round set locked_title = null, locked_author = null, locked_book_key = null, locked_at = null, updated_at = now() where id = 1;
end;
$$;

-- Save the locked pick to history and hand the turn to the next person in the rotation.
create or replace function public.pass_turn() returns void
language plpgsql security definer set search_path = public as $$
declare r pick_round; nxt uuid;
begin
  if not private.can_pick() then raise exception 'Only the person whose turn it is (or a moderator) can pass the turn.'; end if;
  select * into r from pick_round where id = 1 for update;
  if r.locked_at is null and not private.is_admin() then raise exception 'Lock in your pick first.'; end if;
  if r.locked_at is not null then
    insert into pick_history (title, author, book_key, picker_id, picker_name)
    values (r.locked_title, r.locked_author, r.locked_book_key, r.picker_id, (select display_name from profiles where id = r.picker_id));
  end if;
  select pr.user_id into nxt from pick_rotation pr
    where pr.position > coalesce((select position from pick_rotation where user_id = r.picker_id), -1)
    order by pr.position limit 1;
  if nxt is null then select user_id into nxt from pick_rotation order by position limit 1; end if;
  update pick_round set picker_id = nxt, shortlist = '[]'::jsonb, eliminated = '[]'::jsonb, result_index = null, spun_at = null, spun_by = null,
    locked_title = null, locked_author = null, locked_book_key = null, locked_at = null, updated_at = now() where id = 1;
end;
$$;

create or replace function public.admin_set_rotation(ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  delete from pick_rotation where true;
  insert into pick_rotation (user_id, position)
    select u.id, u.ord from unnest(ids) with ordinality as u(id, ord)
    join profiles p on p.id = u.id where p.is_local or p.is_admin
    on conflict (user_id) do nothing;
  -- If nobody has the turn yet (or the picker left the rotation), give it to the first person.
  update pick_round set picker_id = (select user_id from pick_rotation order by position limit 1)
    where id = 1 and (picker_id is null or picker_id not in (select user_id from pick_rotation));
end;
$$;
create or replace function public.admin_set_picker(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  if not exists (select 1 from pick_rotation where user_id = target) then raise exception 'Add them to the rotation first.'; end if;
  update pick_round set picker_id = target, shortlist = '[]'::jsonb, eliminated = '[]'::jsonb, result_index = null, spun_at = null, spun_by = null,
    locked_title = null, locked_author = null, locked_book_key = null, locked_at = null, updated_at = now() where id = 1;
end;
$$;

do $$ declare f text; begin
  foreach f in array array['get_pick_round()', 'picker_set_shortlist(jsonb)', 'picker_spin(text)', 'picker_reset_spins()', 'picker_lock(int)',
    'picker_unlock()', 'pass_turn()', 'admin_set_rotation(uuid[])', 'admin_set_picker(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
