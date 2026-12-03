import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectMemory, isError, textOf } from './helpers.ts';
import { RateLimiter, loadDemoShop } from '../src/logic.ts';

test('rate limit: the call after the limit is refused with a plain message, and nothing breaks', async () => {
  const limiter = new RateLimiter(3, 60_000, () => 1_000);
  const mem = await connectMemory({ shop: loadDemoShop(), limiter });
  try {
    for (let i = 0; i < 3; i++) assert.equal(isError(await mem.client.callTool({ name: 'whoami', arguments: {} })), false);
    const refused = await mem.client.callTool({ name: 'whoami', arguments: {} });
    assert.equal(isError(refused), true);
    assert.match(textOf(refused), /rate limit/i);
  } finally {
    await mem.close();
  }
});
