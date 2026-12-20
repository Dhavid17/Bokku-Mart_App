-- Makes the first manager. They must make an account in the app and confirm their email first.
-- Put their email in place of the words in capitals, then run this in the Neon SQL editor.
insert into public.staff (user_id, store_id, role)
select u.id, 'ketu', 'manager' from neon_auth."user" u join public.profiles p on p.id = u.id
where u.email = lower('MANAGER EMAIL') and u."emailVerified"
on conflict (user_id) do update set role = 'manager', store_id = excluded.store_id, active = true;
