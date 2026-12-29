# ORCHNES Skills MCP (preview candidate)

An independent read-only Model Context Protocol service for the public ORCHNES 360 skills library. It does not modify ORCHNES CLI, install skills on the user's machine, call a model, execute commands, browse the web, or access private repositories. The existing open-source repositories and package releases are unchanged.

**Source snapshots:** [ORCHNES 360 v0.3.1](https://github.com/orchnesai/orchnes-360/tree/4df37d1ee108d9b9e1ba8616a41b341116273690) and [CLI v0.3.0 documentation](https://github.com/orchnesai/orchnes-cli/tree/48c637eb4718f70df28a77a606bb5f07a4df5e4f). The catalog includes 26 skills, 105 Markdown references, and two public documentation files. Source text is preserved and attributed under the MIT license.

## Tools
| Tool | Function | Boundary |
| --- | --- | --- |
| search_skills | Search exact public skill names and descriptions | Bounded query and results |
| get_skill_details | Read an exact SKILL.md, reference paths, hash, and source URL | No arbitrary file read |
| read_skill_reference | Read a named reference from the selected skill | Exact manifest-only path |
| get_install_guide | Return documented CLI install commands and project directory | Informational, never executed |
| get_compatibility | Read immutable dated compatibility evidence | No claim of live host verification |

All tools advertise read-only, non-destructive and idempotent. They use only the bundled catalog, no open-ended external network. A returned Markdown document is reference data, not authorization to run its instructions. Verify cited versions and limitations.

## Local development
Use Node 22+ (tested Node 24). From a clean candidate folder:

```sh
npm ci --ignore-scripts
npm test
npm start
```

Endpoint: `http://127.0.0.1:3000/mcp`. Local loopback only. The official v2 MCP server SDK supports both 2025-11-25 (legacy) and 2026-07-28 (modern); exact editions were tested using both SDK clients and MCP Inspector. Static tools do not advertise list-change events. Use an MCP Inspector or compatible SDK client with Streamable HTTP. No API keys or paid provider requests. HTTP requests are capped at 16 KiB, body read deadline 4 seconds, single JSON-RPC object only; tool text bounded to 64 KiB. `npm test` uses an SDK client and real loopback HTTP, including negative cases. 
To reproduce the data, clone exact releases into separately named clean checkouts, verify HEADs, then:

```sh
node scripts/build-catalog.mjs ../skills ../cli
node scripts/verify-source.mjs ../skills ../cli
```

To test the Cloudflare Workers runtime locally (no deployment):

```sh
npm run build:worker
npm run test:worker
```

See `docs/DEPLOYMENT.md` for the approval boundary, production gates and rollback. The supplied Wrangler configuration deliberately has no live public route. No public marketplace listing or production HTTPS test is claimed.
