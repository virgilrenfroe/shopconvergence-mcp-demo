// Smoke test for the BUILT server (dist/), the file the README tells people to run.
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const client = new Client({ name: 'smoke', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: ['dist/stdio.js'] }));
const r = await client.callTool({ name: 'balance_due', arguments: { customer: 'Smith' } });
const owed = r.structuredContent?.balance_due_cents;
await client.close();
if (owed !== 690000) {
  console.error(`SMOKE FAIL: expected 690000 cents owed on the Smith job, got ${owed}`);
  process.exit(1);
}
console.log('SMOKE OK: dist/stdio.js answers balance_due for Smith with 690000 cents');
