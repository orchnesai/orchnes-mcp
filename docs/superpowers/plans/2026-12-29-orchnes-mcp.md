# ORCHNES MCP Implementation Plan
> **For agentic workers:** Use superpowers:executing-plans task-by-task, then independent final review.
**Goal:** Portable, immutable public skill catalog via a genuine read-only MCP service.
**Architecture:** Standalone Node/Web-standard service; pinned public catalog generated offline and verified. Existing repos unchanged.
**Tech stack:** Node 24, pinned official MCP SDK v2.6.0 (legacy v1 client retained for regression) and Zod, Node test runner, Worker-compatible Fetch API.
**Spec:** docs/superpowers/specs/2026-12-29-orchnes-mcp-design.md

## Global constraints
No mutation or model calls, arbitrary FS, remote URLs, or execution. Exact commit sources. No live endpoint, release, or quota spend without authorization. No logging of queries/args. Narrow inputs and source attribution.
## Review focus
Path traversal, missing ID, query caps, origin/oversized body, false compatibility claims, and two simultaneous request instances; all test before implementation.
### Task 1: catalog
- [x] Write tests for exact 26 names, 105 ref paths, verified hashes, query bounds and missing or traversal rejection.
- [x] Run node --test test/catalog.test.mjs and confirm expected missing behavior.
- [x] Generate catalog from exact tracked source; implement read-only catalog functions, target guides and compatibility evidence.
- [x] Rerun suite; assert exact source hashes.
### Task 2: MCP transport
- [x] Write SDK client end-to-end tests for initialize, listing and all five tools, invalid schema/inputs, origin, body size, no auth, no state changes.
- [x] Run node --test test/mcp.test.mjs; observe RED.
- [x] Implement SDK transport + handler and Node adapter (local); separately configure Worker emulator; no production deploy.
- [x] Rerun and inspect metadata, test isolation and failures. 
### Task 3: review
- [x] Complete all local tests and actual SDK/Inspector commands. Pin lock and audit dependencies, include MIT/license attribution and deployment plan. Verify both original repositories unchanged.
- [x] Independent Codex-style reviewer gates candidate; fix findings with RED/GREEN and rerun. Present candidate, limitations, and ask for deployment/PR as appropriate.
