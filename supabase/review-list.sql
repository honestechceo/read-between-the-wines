-- The blog's review list (books writers plan to review; private to writers and mods)
-- and a public lookup of published reviews for a book. Safe to re-run.
create table if not exists public.blog_review_queue (
  id bigint generated always as identity primary key,
  book_key text not null check (char_length(book_key) <= 80),
  title text not null check (char_length(title) between 1 and 200),
  author text check (char_length(author) <= 120),
  added_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (book_key)
);
alter table public.blog_review_queue enable row level security;
drop policy if exists "writers read list" on public.blog_review_queue;
create policy "writers read list" on public.blog_review_queue for select to authenticated using (private.is_writer());
drop policy if exists "writers add to list" on public.blog_review_queue;
create policy "writers add to list" on public.blog_review_queue for insert to authenticated with check (private.is_writer() and added_by = auth.uid());
drop policy if exists "writers remove from list" on public.blog_review_queue;
create policy "writers remove from list" on public.blog_review_queue for delete to authenticated using (private.is_writer());
grant select, insert, delete on public.blog_review_queue to authenticated;
grant usage on all sequences in schema public to authenticated;

drop function if exists public.book_reviews(text, text);
create function public.book_reviews(p_key text, p_title text) returns table (id bigint, title text, rating smallint, spice smallint, author_name text, published_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.title, p.rating, p.spice, p.author_name, p.published_at from blog_posts p
  where p.published and p.kind = 'review'
    and (p.book_key = p_key or (p_title is not null and lower(p.book_title) = lower(p_title)))
  order by p.published_at desc limit 5;
$$;
revoke all on function public.book_reviews(text, text) from public;
grant execute on function public.book_reviews(text, text) to anon, authenticated;
