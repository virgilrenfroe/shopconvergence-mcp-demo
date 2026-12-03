# Third-party software

Licenses were read from the published packages on Dec 3, 2026. Each is used unmodified as a dependency; nothing is vendored or copied.

| Package | Version | License | Used for |
|---|---|---|---|
| `@modelcontextprotocol/server` | 2.4.0 | Apache-2.0 (package field; the LICENSE file also carries MIT text for earlier contributions) | MCP server, stdio and Streamable HTTP handling |
| `@modelcontextprotocol/node` | 2.1.2 | Apache-2.0 | Node HTTP adapter and localhost Host/Origin guards |
| `@modelcontextprotocol/client` | 2.4.0 | Apache-2.0 | Dev only: the test client |
| `zod` | 4.6.7 | MIT | Tool input schemas |
| `typescript` | 7.0.2 | Apache-2.0 | Dev only: typecheck and build |
| `@types/node` | 24.x | MIT | Dev only: Node typings |

Apache-2.0 notices are kept in each package's own LICENSE file under `node_modules`. This repository's own code is MIT (see `LICENSE`).
