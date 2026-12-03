import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { isLoopbackHost, startHttpServer } from '../src/http.ts';
import { dataOf } from './helpers.ts';

test('HTTP: only loopback addresses are accepted as a bind host', () => {
  for (const ok of ['127.0.0.1', 'localhost', '::1']) assert.equal(isLoopbackHost(ok), true, ok);
  for (const bad of ['0.0.0.0', '::', '192.168.1.20', 'example.com', '']) assert.equal(isLoopbackHost(bad), false, bad);
});

test('HTTP: refuses to start on a non-loopback host', async () => {
  await assert.rejects(() => startHttpServer({ host: '0.0.0.0', port: 0 }), /loopback/i);
});

test('HTTP: a real MCP client can call whoami over Streamable HTTP on loopback', async () => {
  const srv = await startHttpServer({ host: '127.0.0.1', port: 0 });
  try {
    const client = new Client({ name: 'http-test-client', version: '1.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(srv.url)));
    const r = await client.callTool({ name: 'whoami', arguments: {} });
    assert.equal(dataOf<{ shop: string; read_only: boolean }>(r).shop, 'Juniper Ridge Home Works');
    assert.equal(dataOf<{ read_only: boolean }>(r).read_only, true);
    const bal = await client.callTool({ name: 'balance_due', arguments: { customer: 'Smith' } });
    assert.equal(dataOf<{ balance_due_cents: number }>(bal).balance_due_cents, 690000);
    await client.close();
  } finally {
    await srv.close();
  }
});

test('HTTP: a request with a foreign Host header is rejected (DNS rebinding guard)', async () => {
  const srv = await startHttpServer({ host: '127.0.0.1', port: 0 });
  try {
    const url = new URL(srv.url);
    const status = await new Promise<number>((resolve, reject) => {
      const req = request(
        { host: '127.0.0.1', port: Number(url.port), path: '/mcp', method: 'POST', headers: { Host: 'evil.example', 'content-type': 'application/json', accept: 'application/json, text/event-stream' } },
        (res) => { res.resume(); resolve(res.statusCode ?? 0); }
      );
      req.on('error', reject);
      req.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }));
    });
    assert.equal(status, 403);
  } finally {
    await srv.close();
  }
});

test('HTTP: any path other than /mcp is a 404', async () => {
  const srv = await startHttpServer({ host: '127.0.0.1', port: 0 });
  try {
    const url = new URL(srv.url);
    const status = await new Promise<number>((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: Number(url.port), path: '/admin', method: 'GET' }, (res) => { res.resume(); resolve(res.statusCode ?? 0); });
      req.on('error', reject);
      req.end();
    });
    assert.equal(status, 404);
  } finally {
    await srv.close();
  }
});
