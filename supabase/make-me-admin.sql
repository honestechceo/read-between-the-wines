-- Run ONCE after you've signed up in the app and confirmed your email
-- (Supabase → SQL Editor). Replace the email if you used a different one.
update public.profiles
set is_admin = true, is_member = true
where id = (select id from auth.users where email = 'honestechceo@gmail.com');
