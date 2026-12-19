# Bokku Mart

Two phone apps and one secure backend for a Nigerian discount supermarket.

* `apps/shopper` is the app for shoppers. It also builds as a website.
* `apps/staff` is the app for store staff: packing orders, checking passes at the door, and the manager's day.
* `packages/shared` holds the look, the product drawings, the fonts and the sign in.
* `supabase` holds the database, its rules and the server functions.

This is a concept. It is not an official Bokku Mart product. Products, prices and orders are samples. Get written permission from the company before you publish it under their name.

## Pitch mode

With no server set, both apps run on sample data. No money moves. A pass made on the shopper phone scans on the staff phone, so you can show the whole trip with two phones:

With only one phone, install both apps on it and tap Show it in the staff app under the code.

1. Shopper phone: add a few items, choose Pay here and walk out, then Pay and get pass.
2. Staff phone: open Door and scan the code. It says Let them go. Scan it again and it says Already used.
3. Shopper phone: order again with Pack it for me. Staff phone: scan that code and the order joins the packing list.
4. Shopper phone: open Messages and use Show one now to make any notification arrive at once. Price and stock alerts come true after about a minute.
5. Staff phone: wait 45 seconds on Pack. A new order arrives with a notification.

## Run it

You need Node 22.13 or newer.

    npm install
    npm run shopper
    npm run staff

## Checks

    npm test             logic and upload and signature checks
    npm run test:db      attacks the database rules, needs a local Postgres
    npm run test:stack   attacks a running Supabase
    npm run scan         looks for secrets in files and the whole git history
    npm audit

All of these run on GitHub after every push and once a week.

## Make a release

    git tag v1.0.1 && git push origin v1.0.1

Or on GitHub open Releases, choose Draft a new release, type a new tag such as v1.0.1 and publish. The APK files are added about 40 minutes later.

GitHub builds both APK files, installs them on an Android emulator, uses them, and publishes them only if nothing fails.
Each build is signed with a new random key unless you add your own, so you must remove the old copy before you install a new one. To fix that for good, run `bash scripts/make-key.sh` once on your computer. It needs Java and the GitHub command line tool. Keep a backup of the file it makes. If you lose it you cannot update the app.

## Go live

1. Make a Supabase project, then `npx supabase link` and `npx supabase db push --include-seed`.
2. Copy the sign in settings: `npx supabase config push`. Add your own email sender in the dashboard, because the built in one is only for testing.
3. Set the secrets named in `supabase/functions/.env.example` with `npx supabase secrets set`.
4. Put the functions online: `npx supabase functions deploy`.
5. In Paystack, set the webhook to `https://YOUR PROJECT.supabase.co/functions/v1/paystack-webhook`.
6. Run `supabase/after-deploy.sql` in the SQL editor. It starts the reminders and makes the first manager.
7. Copy `.env.example` to `.env` in each app and fill in the two public values.
8. For push messages while the app is closed, run `npx eas-cli init` in each app and add a Firebase key to Expo.

Read `SECURITY.md` before you launch.
