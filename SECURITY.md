# Security

No system is impossible to hack. This page says what protects this one, how each point is checked, and what is still on you.

## What is in place

| Area | How it works | Checked by |
| --- | --- | --- |
| Own data only | Row level security on every table. Each shopper can read only their own rows | `rules.db.test.ts`, `api.db.test.ts`, `live.site.test.ts` |
| Server side permissions | The database has no public address for apps. One function takes a short list of named requests, checks who is asking, and steps down to a role with few rights before it touches data | same |
| Manager tools | Need the manager role and a code from an authenticator app, checked on the server. Good for 12 hours on that one sign in. Each code works once and the key is stored encrypted | same |
| Email | Nothing works until the address is confirmed with a 6 digit code. Codes are stored as hashes and last 5 minutes | `live.site.test.ts` |
| Passwords | 10 or more characters with letters and numbers. Hashed by Neon Auth. A reset signs out every phone | `live.site.test.ts` |
| Sign in tokens | Keychain on iPhone, Keystore on Android. On the website they stay in memory, so a reload signs you out. Checked in the database on every request, so signing out works at once | `rules.db.test.ts` |
| Secrets | Only in the Neon function settings. The apps hold one public address and no keys | `scan.ts`, code review |
| Git | `.env`, keys and key stores are ignored. Every file in every commit is scanned | `scan.ts` |
| Logs | The function logs a short reason and an order id. No emails, tokens, codes or request bodies | code review |
| SQL injection | Values are always parameters. No SQL is built from text a person typed | `rules.db.test.ts` |
| Form input | Checked in the app for comfort and in the database for safety | `rules.db.test.ts` |
| Cross site scripting | React escapes text, no raw HTML from data, strict content policy | `headers.ts` |
| Uploads | None. The app has no upload, so there is nothing to attack | code review |
| Webhooks | Paystack signature checked on the exact body, amount and currency must match, each event counts once | `api.db.test.ts` |
| Rate limits | Sign in, codes, emails, orders, payments, returns, pass checks, second step, team changes | `rules.db.test.ts`, `api.db.test.ts` |
| Passes | Random 122 bit token. Looked up, judged and marked used in one locked step | two doors test |
| Website headers | Content policy, HSTS, no framing, no sniffing, tight referrer and permissions | `headers.ts` |
| Android | Release build, shrunk code, no plain HTTP, no backup of app data, no debug key | `release.yml` |
| Fonts | Five files served from this repo. Nothing is requested from Google | `check.yml` |
| Packages | No known holes. Build tools pinned to exact commits. Checked every week | `npm audit` |

## Still on you before launch

* Neon Auth has its own public address. Someone who calls it directly can make an account with an 8 character password, and still has to confirm the email. They gain nothing else.
* New Neon projects allow Google sign in through a shared test app. The apps do not use it. Turn it off in Neon under Settings, Better Auth.
* The function connects as the database owner before it steps down to a smaller role, because that is the address Neon gives it.
* Add a CAPTCHA to sign up if bots arrive.
* Pay a person to test it from outside before real money moves.
* Write a privacy policy and register under the Nigeria Data Protection Act.
* Send refunds. The app records what is owed. It does not move money back yet.
* Use your own signing key and keep a backup.

## Wallet and points

| What | How | Tested by |
| --- | --- | --- |
| Only the server adds money | Every change is one row that is never edited. Phones have no way to write a row; money comes only from a checked payment, a refund or points | `rules.db.test.ts` |
| No double spending | Each person's money changes one at a time, so two phones paying at the same moment cannot spend the same naira | `rules.db.test.ts` |
| Exact amounts | A top up counts only if Paystack says the same amount, in naira, once. A second card payment for a paid order goes into the wallet instead of being lost | `rules.db.test.ts`, `api.db.test.ts` |
| Points cannot be made up | Tasks are counted from paid orders on the server and paid once a week. The game's answers stay on the server until you play, and you play once a day | `rules.db.test.ts`, `live.site.test.ts` |

## Practice payments

The live server gives a real pass without taking money until a Paystack key is set. Do not use it at a real door before then.

## Pitch mode is not secure

The demo in each APK talks to no server. Its pass codes can be copied and prove nothing. Use it to show the idea, never at a real door.

## Found a problem?

Write to the owner of this repository in private. Please do not open a public issue.
