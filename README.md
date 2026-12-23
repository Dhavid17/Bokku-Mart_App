# Bokku Mart

Two phone apps and one secure backend for a Nigerian discount supermarket.

* `apps/shopper` is the app for shoppers. It also builds as a website.
* `apps/staff` is the app for store staff: packing orders, checking passes at the door, and the manager's day.
* `packages/shared` holds the look, the product drawings, the fonts and the sign in.
* `server/db` holds the database and its rules, for Neon Postgres.
* `server/api` is the one server function the apps talk to. It has no outside packages.

This is a concept. It is not an official Bokku Mart product. Products, prices and orders are samples. Get written permission from the company before you publish it under their name.

## The demo

There are two APK files, bokku-shopper.apk and bokku-staff.apk. Each opens on the live service and also holds a demo on sample data, with no account and no network. No money moves in the demo.

* Shopper: tap Just looking? Try the demo on the welcome screen, or Try the demo in the menu. Leave it from the same menu.
* Staff: tap Try the demo with sample data on the sign in screen. Leave it at the bottom of Today.

Switching restarts the app. The demo keeps its own basket and orders, so it never touches a real account. A build made with no server set always runs the demo.

A pass made on the shopper phone scans on the staff phone, so you can show the whole trip with two phones:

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
    npm run test:db      attacks the database and the server, needs a local Postgres
    npm run scan         looks for secrets in files and the whole git history
    npm audit

All of these run on GitHub after every push and once a week. The Live server test on GitHub makes real accounts with real emails on the live server, then deletes them.

## Make a release

    git tag v1.0.1 && git push origin v1.0.1

Or on GitHub open Releases, choose Draft a new release, type a new tag such as v1.0.1 and publish. The APK files are added about 40 minutes later.

GitHub builds both APK files, installs them on an Android emulator, uses them, and publishes them only if nothing fails.
Each build is signed with a new random key unless you add your own, so you must remove the old copy before you install a new one. To fix that for good, run `bash scripts/make-key.sh` once on your computer. It needs Java and the GitHub command line tool. Keep a backup of the file it makes. If you lose it you cannot update the app.

## Wallet, points and Cheaper Pick

* **Wallet.** Shoppers add money by card on Paystack (or practice money while no Paystack key is set) and pay for a whole order in one tap. Refunds for returns and money for items the packer could not find go into the wallet at once. A wallet holds up to ₦300,000, and an account with money in it cannot be deleted until it is spent.
* **Points.** One point for every ₦100 spent. Silver members (2,000 points in a year) get half as much again, Gold members (6,000) double. Every 500 points becomes ₦500 in the wallet.
* **Weekly tasks.** Five tasks that start again every Monday, such as shopping twice or trying Pack it for me. The server counts the progress and pays each one once a week. Change them in `server/db/4_rewards.sql` and `packages/shared/src/rewards.ts`; a test checks the two match.
* **Cheaper Pick.** A daily game: five pairs of products, pick the cheaper one. The server chooses the pairs, keeps the answers hidden until you play, scores it and allows one play a day. Up to 30 points.
* **Managers** can change a price from the Today tab, by half or double at most. Shoppers waiting for that price are told straight away.

## The live server

The project is called bokku-mart in Neon, in Frankfurt. Accounts are Neon Auth, the data is Neon Postgres, and `server/api` is a Neon Function. Paying is in practice mode: orders and passes are real on the server, and no money moves.

**Make the first manager.** Make an account in the staff app and confirm the email. Put that email in `server/db/first-manager.sql` and run it in the Neon SQL editor. That manager adds everyone else from the Today tab.

**Take real money.** In Neon open Functions, then api, then its environment variables. Add `PAYSTACK_SECRET_KEY`. In Paystack set the webhook to the function address with `/paystack` on the end. Practice mode turns itself off as soon as the key is there.

**Send email from your own address.** In Neon open Settings, then Better Auth, and add your own SMTP sender. The shared one is for testing and has a low limit.

**Push messages while the app is closed.** Run `npx eas-cli init` in each app and add a Firebase key to Expo. Until then messages arrive while the app is open.

**The website.** If you host the shopper app as a website, add its address to `ALLOWED_ORIGINS` on the function.

**iPhone.** Run the iPhone build workflow on GitHub to build both apps for the iPhone simulator and open them there. For a real iPhone you need an Apple developer account; then run `npx eas-cli build --platform ios --profile production` in each app.

**Change the server.** Edit `server/api`, then:

    npm run test:db
    npx neon functions deploy api --src server/api/index.ts

**Start again in a new Neon project.** Turn on Better Auth with email codes, run the four numbered files in `server/db` in order, deploy the function, add its address as a trusted domain in Better Auth, turn off localhost, and add a schedule that calls `/clock` every 15 minutes. Then change the address in the two workflows, `vercel.json` and `_headers`.

Read `SECURITY.md` before you launch.
