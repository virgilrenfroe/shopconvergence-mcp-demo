import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/client/stdio';
import { fileURLToPath } from 'node:url';
import { createShopServer } from '../src/server.ts';
import type { RateLimiter, Role, Shop } from '../src/logic.ts';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

export interface Connected {
  client: Client;
  close: () => Promise<void>;
}

/** Spawn the real stdio server as a child process and connect an official MCP client to it. */
export async function connectStdio(env: Record<string, string> = {}): Promise<Connected> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['src/stdio.ts'],
    cwd: ROOT,
    env: { ...getDefaultEnvironment(), ...env },
    stderr: 'pipe'
  });
  const client = new Client({ name: 'golden-test-client', version: '1.0.0' });
  await client.connect(transport);
  return { client, close: () => client.close() };
}

/** Connect in-process (no child process, no network) to a server built from a custom shop. */
export async function connectMemory(opts: { shop: Shop; role?: Role; limiter?: RateLimiter }): Promise<Connected> {
  const server = createShopServer(opts);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'memory-test-client', version: '1.0.0' });
  await client.connect(clientSide);
  return { client, close: () => client.close() };
}

type CallResult = Awaited<ReturnType<Client['callTool']>>;

export function textOf(result: CallResult): string {
  const content = (result as { content?: Array<{ type: string; text?: string }> }).content ?? [];
  return content.map((c) => (c.type === 'text' ? (c.text ?? '') : '')).join('\n');
}

export function dataOf<T = Record<string, unknown>>(result: CallResult): T {
  const s = (result as { structuredContent?: unknown }).structuredContent;
  if (!s) throw new Error('no structuredContent in result: ' + textOf(result));
  return s as T;
}

export function isError(result: CallResult): boolean {
  return (result as { isError?: boolean }).isError === true;
}

/** Collect every object key at any depth, for "no money fields" checks. */
export function allKeys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v) => allKeys(v, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      allKeys(v, out);
    }
  }
  return out;
}

export const MONEY_KEY = /cents|amount|price|cost|revenue|deposit|balance|paid|contract|draw/i;
