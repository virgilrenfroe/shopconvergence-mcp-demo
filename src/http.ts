// Streamable HTTP entry, loopback only. The handler itself checks no Host or Origin header,
// so the guards are mounted in front of it, as the MCP SDK docs require for a local bind.
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { RateLimiter, loadDemoShop, parseRole } from './logic.ts';
import type { Role, Shop } from './logic.ts';
import { createShopServer } from './server.ts';

export function isLoopbackHost(host: string): boolean {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}

export interface HttpOptions {
  host?: string;
  port?: number;
  shop?: Shop;
  role?: Role;
}

export interface RunningHttp {
  server: Server;
  url: string;
  close: () => Promise<void>;
}

export async function startHttpServer(opts: HttpOptions = {}): Promise<RunningHttp> {
  const host = opts.host ?? '127.0.0.1';
  if (!isLoopbackHost(host)) {
    throw new Error(`Refusing to bind "${host}": this demo only listens on a loopback address (127.0.0.1, localhost or ::1).`);
  }
  const shop = opts.shop ?? loadDemoShop();
  const role = opts.role ?? parseRole(process.env.SHOP_MCP_ROLE);
  const limiter = new RateLimiter(60, 60_000); // shared across requests: the factory below runs once per request

  const mcp = createMcpHandler(() => createShopServer({ shop, role, limiter }));
  const nodeHandler = toNodeHandler(mcp);
  const validateHost = localhostHostValidation();
  const validateOrigin = localhostOriginValidation();

  const server = createServer((req, res) => {
    if (!validateHost(req, res) || !validateOrigin(req, res)) return;
    if ((req.url ?? '').split('?')[0] !== '/mcp') {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      return;
    }
    void nodeHandler(req, res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port ?? 8787, host, () => resolve());
  });
  const { port } = server.address() as AddressInfo;
  const shownHost = host === '::1' ? '[::1]' : host;
  return {
    server,
    url: `http://${shownHost}:${port}/mcp`,
    close: async () => {
      await mcp.close();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };
}
