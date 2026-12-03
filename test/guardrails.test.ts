/**
 * Repo-level guardrails. These keep the public repo clean: no confidential names, no secrets,
 * no live URLs, no write or network APIs in the server, and docs that match the real tool list.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT, connectMemory } from './helpers.ts';
import { loadDemoShop } from '../src/logic.ts';

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);
const SKIP_FILES = new Set(['package-lock.json']);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || SKIP_FILES.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}
const files = walk(ROOT).map((f) => ({ path: relative(ROOT, f), text: readFileSync(f, 'utf8') }));

// SHA-256 of lowercase tokens that must never appear in this public repo. Hashes only, so the list itself leaks nothing.
const DENY_HASHES = new Set([
  '5a9cea259640cac7ec4428c3d584606845c2cb0d6c353252c6487b2cc0be6653',
  '3bb8d0201f1799599b19e7aba685a764b1047b64faf3f8434e0c5c742f8e2310',
  'b28e6adc662c2b1613e37d5e4c41d71b0785bdcfef2472639dc6ad8273015b74',
  '3a7a865ad5d8ff7ddac9e5dd216792e7cf52c3ade31dd11780c75de4d21be5ef',
  '77f6ab19aa5978996d61caa083d4ceee6f9afa5598b36ce274ffd7ed83a0fb1e',
  '2f5832846744fad694d8ed3c9941ca96799086ea2858a82f52e048ece54cc21b',
  'e34d1c9011e06204d0540f17e6370d18d2163d69944a3b43b5c92d68d89096fe',
  'f1a84e661af52aa39004fbe21c2444da23d3f9631fd1cf12d833c99505129a2b',
  '7924ab2e67bfd93aeeadc2a851603e95808a84662d5788f3c4f9c0dba0636e43'
]);

test('no confidential or private-project names anywhere in the repo (hashed token denylist)', () => {
  const hits: string[] = [];
  for (const f of files) {
    for (const tok of new Set(f.text.toLowerCase().match(/[a-z0-9]+/g) ?? [])) {
      if (DENY_HASHES.has(createHash('sha256').update(tok).digest('hex'))) hits.push(`${f.path}: a denylisted token`);
    }
  }
  assert.deepEqual(hits, []);
});

test('no secret-shaped strings or key files', () => {
  const patterns = [/gh[pousr]_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/, /sk-[A-Za-z0-9]{20,}/, /xai-[A-Za-z0-9]{20,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\b(api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{8,}/i];
  const hits = files.flatMap((f) => patterns.filter((p) => p.test(f.text)).map(() => f.path));
  assert.deepEqual(hits, []);
  assert.ok(!files.some((f) => /(^|\/)\.env/.test(f.path)), 'no .env files');
});

test('every URL in the repo points at an allow-listed host (no live desk, no hosted deployment)', () => {
  const allowed = [/^localhost$/, /^127\.0\.0\.1$/, /(^|\.)shopconvergence\.com$/, /^github\.com$/, /(^|\.)modelcontextprotocol\.io$/, /^code\.visualstudio\.com$/, /^cursor\.com$/, /^claude\.ai$/, /^example\.com$/, /(^|\.)example\.com$/, /^json-schema\.org$/, /^www\.apache\.org$/, /^opensource\.org$/];
  const bad: string[] = [];
  for (const f of files) {
    for (const m of f.text.matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)) {
      const host = (m[1] ?? '').toLowerCase().replace(/\.$/, '');
      if (!allowed.some((re) => re.test(host))) bad.push(`${f.path}: ${host}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('the server source has no write APIs and no outbound network APIs (read-only by construction)', () => {
  const forbidden = [/\bfetch\s*\(/, /node:https/, /node:child_process/, /\bwriteFile(Sync)?\b/, /\bappendFile(Sync)?\b/, /\bcreateWriteStream\b/, /\bunlink(Sync)?\b/, /\brm(Sync)?\s*\(/, /\bmkdir(Sync)?\b/, /\brename(Sync)?\b/, /\bXMLHttpRequest\b/, /process\.env\.[A-Z_]*(KEY|TOKEN|SECRET)/];
  const hits = files
    .filter((f) => f.path.startsWith('src/'))
    .flatMap((f) => forbidden.filter((p) => p.test(f.text)).map((p) => `${f.path}: ${p}`));
  assert.deepEqual(hits, []);
});

test('copy rules: banned phrases never appear in the repo', () => {
  const banned = [/\bbeat\b/i, /vibe coding/i, /saas is dead/i];
  const hits = files
    .filter((f) => f.path !== 'test/guardrails.test.ts')
    .flatMap((f) => banned.filter((p) => p.test(f.text)).map((p) => `${f.path}: ${p}`));
  assert.deepEqual(hits, []);
});

test('licensing files: MIT license, package license field, third-party notices', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { license: string };
  assert.equal(pkg.license, 'MIT');
  assert.match(readFileSync(join(ROOT, 'LICENSE'), 'utf8'), /MIT License/);
  const third = readFileSync(join(ROOT, 'THIRD_PARTY.md'), 'utf8');
  for (const dep of ['@modelcontextprotocol/server', '@modelcontextprotocol/node', '@modelcontextprotocol/client', 'zod', 'typescript']) {
    assert.ok(third.includes(dep), `THIRD_PARTY.md lists ${dep}`);
  }
});

test('demo data is clearly fictional: example.com emails, 555 phones, disclaimer present', () => {
  const shop = loadDemoShop();
  assert.match(shop.shop.disclaimer, /Fictional demo shop/);
  for (const c of shop.contacts) {
    assert.match(c.email, /@example\.com$/, `${c.id} email`);
    assert.match(c.phone, /^\d{3}-555-01\d\d$/, `${c.id} phone`);
  }
});

test('README: names every real tool, links shopconvergence.com, covers all three clients, and its JSON snippets parse', async () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes('https://shopconvergence.com/'), 'links to shopconvergence.com');
  for (const client of ['Claude Desktop', 'VS Code', 'Cursor']) assert.ok(readme.includes(client), `mentions ${client}`);
  const mem = await connectMemory({ shop: loadDemoShop(), role: 'owner' });
  try {
    const tools = (await mem.client.listTools()).tools.map((t) => t.name);
    for (const t of tools) assert.ok(readme.includes('`' + t + '`'), `README documents the ${t} tool`);
  } finally {
    await mem.close();
  }
  const blocks = [...readme.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1] ?? '');
  assert.ok(blocks.length >= 3, 'at least three JSON config snippets');
  for (const b of blocks) JSON.parse(b.replace(/\/ABSOLUTE\/PATH\/TO/g, '/x'));
});
