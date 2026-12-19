// Fails the build if the website would break its own security headers.
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';

const dir = process.argv[2] ?? 'dist';
const headers = readFileSync(`${dir}/_headers`, 'utf8');
for (const h of ['Content-Security-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy'])
  if (!headers.includes(`${h}: `)) throw new Error(`${h} is missing`);
const script = /script-src ([^;]+)/.exec(headers)![1];
if (/unsafe|\*|http/.test(script)) throw new Error('script-src is too open');
const pages = globSync(`${dir}/**/*.html`);
for (const p of pages) {
  const html = readFileSync(p, 'utf8');
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
    const hash = `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`;
    if (!script.includes(hash)) throw new Error(`${p} has an inline script the policy does not know: ${hash}`);
  }
  if (/\son\w+="/i.test(html)) throw new Error(`${p} has an inline event handler`);
}
console.log(`Headers match ${pages.length} pages.`);
