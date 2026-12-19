-- Run once in the Supabase SQL editor after the functions are live.
-- Replace the two values in capitals. Do not save them in this file.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('PASTE THE SAME VALUE AS CRON_SECRET', 'cron_secret');

select cron.schedule('reminders', '*/5 * * * *', 'select app.run_reminders()');
select cron.schedule('push', '* * * * *', $$
  select net.http_post(
    url := 'https://YOUR PROJECT.supabase.co/functions/v1/push',
    headers := jsonb_build_object('content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb)
$$);

-- Make the first manager. They must sign up and confirm their email first.
insert into public.staff (user_id, store_id, role)
select id, 'ketu', 'manager' from auth.users where email = 'MANAGER EMAIL' and email_confirmed_at is not null;
