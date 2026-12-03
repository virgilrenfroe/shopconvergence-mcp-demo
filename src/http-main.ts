// `npm run start:http`: Streamable HTTP on loopback. HOST and PORT may be set; HOST must stay a loopback address.
import { startHttpServer } from './http.ts';

const running = await startHttpServer({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 8787) });
console.error(`shopconvergence-mcp-demo: read-only demo, listening on ${running.url} (loopback only)`);
process.on('SIGINT', () => void running.close().then(() => process.exit(0)));
