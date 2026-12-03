// Runs every test file, prints one honest total line, and fails on any failure OR any skip.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const files = readdirSync('test').filter((f) => f.endsWith('.test.ts')).sort().map((f) => `test/${f}`);
const total = { pass: 0, fail: 0, skip: 0 };
let crashed = 0;

for (const file of files) {
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-reporter-destination=stdout', file], { encoding: 'utf8' });
  process.stdout.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  const n = (label) => Number(((r.stdout ?? '').match(new RegExp(`ℹ ${label} (\\d+)`)) ?? [])[1] ?? 0);
  const pass = n('pass'), fail = n('fail') + n('cancelled'), skip = n('skipped') + n('todo');
  total.pass += pass; total.fail += fail; total.skip += skip;
  if (r.status !== 0 && fail === 0) { crashed += 1; total.fail += 1; }
  console.log(`FILE ${file}: pass ${pass} fail ${fail} skip ${skip} exit ${r.status}`);
}
console.log(`TESTS pass/fail/skip ${total.pass}/${total.fail}/${total.skip} files=${files.length} crashed=${crashed}`);
process.exit(total.fail || total.skip || crashed || files.length === 0 ? 1 : 0);
