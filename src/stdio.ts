// stdio entry point: Claude Desktop, VS Code and Cursor spawn this as a child process.
// stdout is the protocol channel, so anything we say goes to stderr.
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { RateLimiter, loadDemoShop, parseRole } from './logic.ts';
import { createShopServer } from './server.ts';

const role = parseRole(process.env.SHOP_MCP_ROLE);
const shop = loadDemoShop();
const limiter = new RateLimiter(60, 60_000);

serveStdio(() => createShopServer({ shop, role, limiter }));
console.error(`shopconvergence-mcp-demo: read-only demo shop "${shop.shop.name}", role=${role}, listening on stdio`);
