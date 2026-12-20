// Looks for secrets and private files in everything git knows about: today's files and every past commit.
import { execFileSync } from 'node:child_process';

const git = (...a: string[]) => execFileSync('git', a, { maxBuffer: 1 << 30, encoding: 'utf8' });
const rules: [string, RegExp][] = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY/],
  ['Paystack secret', /\bsk_(?:live|test)_[A-Za-z0-9]{20,}/],
  ['Neon key', /\b(?:napi_[a-z0-9]{40,}|npg_[A-Za-z0-9]{10,})/],
  ['Supabase secret', /\bsb_secret_[A-Za-z0-9_-]{16,}/],
  ['signed token', /\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,})/],
  ['AWS key', /\bAKIA[0-9A-Z]{16}\b/],
  ['Google key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['database address with password', /postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]+@(?!127\.0\.0\.1|localhost)/],
];
const badNames = /(^|\/)(\.env(\.(?!example$)[^/]*)?|.*\.(pem|p8|p12|jks|keystore|key|mobileprovision)|google-services\.json|GoogleService-Info\.plist|credentials\.json|id_rsa.*)$/;

const found: string[] = [];
const files = git('ls-files').split('\n').filter(Boolean);
for (const f of files) if (badNames.test(f)) found.push(`private file in the repo: ${f}`);

let past = new Set<string>();
try {
  past = new Set(git('log', '--all', '--name-only', '--format=').split('\n').filter(Boolean));
  for (const f of past) if (badNames.test(f) && !files.includes(f)) found.push(`private file in an old commit: ${f}`);
  let commit = '';
  for (const line of git('log', '--all', '-p', '--no-color', '--format=commit %h', '--', '.', ':!package-lock.json').split('\n')) {
    if (line.startsWith('commit ')) commit = line.slice(7);
    if (!line.startsWith('+')) continue;
    for (const [name, re] of rules) if (re.test(line)) found.push(`${name} in commit ${commit}`);
  }
} catch { /* No commits yet. */ }
for (const line of git('grep', '-nI', '', '--', '.', ':!package-lock.json').split('\n'))
  for (const [name, re] of rules) if (re.test(line)) found.push(`${name}: ${line.split(':').slice(0, 2).join(' line ')}`);

// The value itself is never printed.
if (found.length) { console.error([...new Set(found)].join('\n')); process.exit(1); }
console.log(`Clean. ${files.length} files today and ${past.size} files across the whole history.`);
