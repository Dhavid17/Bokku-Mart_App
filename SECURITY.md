# Security

No system is impossible to hack. This page says what protects this one, how each point is checked, and what is still on you.

## What is in place

| Area | How it works | Checked by |
| --- | --- | --- |
| Own data only | Row level security on every table. Each shopper can read only their own rows | `rules.db.test.ts`, `live.stack.test.ts` |
| Server side permissions | Phones cannot write orders, prices, passes or roles. Database functions do it after checking who is asking | same |
| Manager tools | Need the manager role and a second code from an authenticator app, checked in the database | same |
| Email | Nothing works until the address is confirmed with a 6 digit code | same |
| Passwords | 10 or more characters with letters and numbers, stored as bcrypt hashes by Supabase Auth | `live.stack.test.ts` |
| Sign in tokens | Keychain on iPhone, Keystore on Android. On the website they stay in memory, so a reload signs you out | code review |
| Secrets | Only in server functions. The app refuses to start with a secret key in it | `scan.ts`, code review |
| Git | `.env`, keys and key stores are ignored. Every file in every commit is scanned | `scan.ts` |
| Logs | Functions log a short reason and an order id. No emails, tokens, codes or request bodies | code review |
| SQL injection | Values are always parameters. No SQL is built from text a person typed | `rules.db.test.ts` |
| Form input | Checked in the app for comfort and in the database for safety | `rules.db.test.ts` |
| Cross site scripting | React escapes text, no raw HTML from data, strict content policy | `headers.ts` |
| Uploads | Judged by their first bytes, 3 MB limit, name made by the server, location data removed, private bucket | `checks.unit.test.ts`, `live.stack.test.ts` |
| Webhooks | Paystack signature checked on the exact body, amount and currency must match, each event counts once | `live.stack.test.ts` |
| Rate limits | Sign in, codes, orders, payments, returns, uploads, pass checks, team changes | `rules.db.test.ts` |
| Passes | Random 122 bit token. Looked up, judged and marked used in one locked step | two doors test |
| Website headers | Content policy, HSTS, no framing, no sniffing, tight referrer and permissions | `headers.ts` |
| Android | Release build, shrunk code, no plain HTTP, no backup of app data, no debug key | `release.yml` |
| Fonts | Five files served from this repo. Nothing is requested from Google | `check.yml` |
| Packages | No known holes. Build tools pinned to exact commits. Checked every week | `npm audit` |

## Still on you before launch

* Turn on leaked password protection in Supabase. It needs a paid plan.
* Add a CAPTCHA to sign up in Supabase if bots arrive.
* Pay a person to test it from outside before real money moves.
* Write a privacy policy and register under the Nigeria Data Protection Act.
* Send refunds. The app records what is owed. It does not move money back yet.
* Use your own signing key and keep a backup.

## Pitch mode is not secure

The pitch APK has no server. Its pass codes can be copied and prove nothing. Use it to show the idea, never at a real door.

## Found a problem?

Write to the owner of this repository in private. Please do not open a public issue.
