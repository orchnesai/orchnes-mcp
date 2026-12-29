# Deployment boundary and public preview

The independent ORCHNES Skills MCP v0.1.0 preview is deployed at `https://mcp.orchnes.dev/mcp` on the dedicated Cloudflare Worker. This has no dependencies on private repositories, model APIs, or storage bindings. Original ORCHNES sites, CLI and skills repositories remain outside this deployment. The reviewed source is [29fbcb0](https://github.com/orchnesai/orchnes-mcp/commit/29fbcb030474868f3f127846a8e83fb9160ff0b2), deployed 29 December 2026.

## Verified scope, 29 December 2026
- Local Node and Worker-emulator verification: 16/16 tests; deployed artifact SHA-256 `8eb0f8e3fa215898dc93469b30c54344f4fe66093d5b1a36e7d29c26e2df52eb`.
- Public HTTPS health endpoint returned 200 with service version 0.1.0. Two distinct real MCP SDK clients (legacy 1.32.3 and modern 2.6.0) negotiated their supported versions, listed all five tools and returned identical response hashes for five matching calls each; catalog search exposed 26 skills.
- Both SDK clients rejected traversal. Eight additional raw HTTP checks confirmed GET on /mcp → 405, disallowed origin → 403, wrong content type → 415, oversized body → 413, malformed body → 400, batch → 400, unconfigured challenge → 404, and unknown route → 404. These are bounded protocol and service checks, not ChatGPT model behavior, load tests, uptime or marketplace approval.
- Cloudflare Worker invocation logging is disabled, confirmed after saved deployment settings and reload on 29 December 2026 at 20:10 UTC. Earlier initial logs may exist subject to the [privacy notice](PRIVACY.md).

## Operational limits and changes

The repository's `wrangler.jsonc` disables workers.dev and preview URLs and declares no custom domains. The host was configured separately with owner approval. Do not add a route or deploy from an unreviewed branch. The reviewed Worker CPU limit is 50 ms per invocation; the zone-level per-IP rate limit for the exact MCP, health and challenge paths is 25 requests in 10 seconds, blocking for 10 seconds. The rate-limit configuration is present; enforcement under load has not been independently tested. See [configuration](https://developers.cloudflare.com/workers/wrangler/configuration/#limits), [platform limits](https://developers.cloudflare.com/workers/platform/limits/) and [pricing](https://developers.cloudflare.com/workers/platform/pricing/).

The preview runs within an existing Workers Paid account. The CPU limit is not an account-wide spending cap; charges may arise if included usage is exceeded. Verify account usage and explicit approved cost scope before any production change. Do not change the account plan, existing sites, zones or global security settings.

## Ongoing gates

1. Keep the service read-only, version-pinned, and without data/storage/model bindings. Retain strict request limits and avoid storing query text, user identities, secrets or returned content. The hosting infrastructure may process ordinary connection metadata; see [privacy notice](PRIVACY.md).
2. Monitor actual health, aggregate usage and costs; any future change must be reviewed and tested on the exact candidate using compatible clients before approval.
3. Only if a portal issues an actual domain challenge, configure the exact challenge value at `/.well-known/openai-apps-challenge`; by default this returns 404. No invented token; verify and remove it when the portal no longer requires it.
4. The ChatGPT listing needs an exact public endpoint, explicit authentication none, verified listing/policy URLs, real host tests and genuine reviewer-accessible demo. Actual ChatGPT model testing and marketplace submission/approval are separate from the public endpoint and are not claimed here.
5. Roll back only this new service by disabling its dedicated route or redeploying a reviewed artifact. Preserve the existing DNS, sites, CLI and other Workers.

[Terms](TERMS.md) · [Support](SUPPORT.md). Official [OpenAI MCP guide](https://developers.openai.com/plugins/build/mcp-server), [app review](https://developers.openai.com/plugins/deploy/app-review), and [submission](https://developers.openai.com/plugins/deploy/submission).
