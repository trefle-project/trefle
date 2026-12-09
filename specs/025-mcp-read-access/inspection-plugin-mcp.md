# Inspection: `@payloadcms/plugin-mcp@3.92.1` and its dependency tree (T001)

**Date**: 2026-12-05 | **Tool**: owner's `inspecter-skill` (`audit.pl`, static; SkillSpector not installed, not run)

**Source**: npm registry, tarballs fetched with `npm pack --ignore-scripts` into a quarantine folder, nothing executed.

| Package | Publisher (npm) | Integrity |
|---|---|---|
| `@payloadcms/plugin-mcp@3.92.1` | GitHub Actions (payloadcms/payload) | `sha512-GvcYlVyP…3/OA==` |
| `@modelcontextprotocol/sdk@1.30.0` | GitHub Actions (modelcontextprotocol/typescript-sdk) | `sha512-xKd8OIzl…eITA==` |
| `@modelcontextprotocol/sdk@1.26.0` | pcarleton | `sha512-Y5RmPncp…iReg==` |
| `mcp-handler@1.1.0` | vercel-release-bot (vercel/mcp-handler) | `sha512-MVCES7g1…AAUg==` |
| `json-schema-to-zod@2.6.1` | stefan-terdell | `sha512-uiHmWH21…JuQ==` |

## Verdict: **CAUTION**

Nothing malicious or deceptive found. Installing as is would add two copies of
the MCP SDK with **published, fixed vulnerabilities**, one of them on the
path that handles our HTTP requests. Acceptable only with the safeguards
below.

## Scope

Adding the plugin to `apps/cms` adds **72 new packages** to Trefle's lockfile
(computed with `npm install --package-lock-only --ignore-scripts` on a copy
of the manifests; 0 removed). All 72 were scanned. None has an install script
(`preinstall`/`install`/`postinstall`).

`audit.pl` over the 72: **0 CRITICAL, 20 HIGH, ~190 MEDIUM** (most are `P9`,
long lines in source maps).

## Evidence

| Rule | Level | Location | Judgement |
|---|---|---|---|
| P2 | HIGH ×4 | `iconv-lite/encodings/sbcs-data-generated.js` | U+200E/200C/FEFF inside legacy code-page tables (Hebrew, Arabic, Thai): data, not hidden text |
| P2 | HIGH ×15 | `zod@3.25.76` tests and `locales/fa` | ZWJ in emoji tests; ZWNJ is correct Persian spelling (« می‌بایست ») |
| P2 | HIGH ×1 | `ip-address/README.md:22` | `<!-- prettier-ignore -->`, a formatter directive |
| AST | MEDIUM | `plugin-mcp/dist/utils/schemaConversion/convertCollectionSchemaToZod.js:44` | `new Function` on Zod code generated from **our own collection config**; called only by the create/update tools, which Trefle does not enable |
| AST | MEDIUM | `mcp-handler/dist/cli/index.js:87` | `execSync("npm install …")` in the scaffolding CLI (`bin`), never imported by the server code; runs only if someone types the command |
| AST | MEDIUM | `@modelcontextprotocol/sdk/dist/*/client/stdio.js`, `examples/client/*` | `spawn`/`exec` in the **client** stdio transport and example clients; not used by a server |
| AST | MEDIUM | `ajv`, `depd`, `qs/dist/qs.js` (browser bundle, not `main`) | code generation from schemas / known bundle helpers |
| SC3 | MEDIUM | SDK `types.js`, `hono`, `jose`, `zod`, `pkce-challenge` | `atob`/`btoa` to validate base64, cookies and JWTs; no decoded code executed |
| E2 / DESTR / P2 | MEDIUM | `hono` docs, `commander`, READMEs, `package.json` build scripts | comments, `eslint-disable` HTML comments, `rm -rf dist` in build scripts never run on install |
| SC9 | MEDIUM | `zod-to-json-schema/.github/CR_logotype-full-color.png` | opened: sponsor logo; chunks IHDR/IDAT/gAMA/pHYs/sRGB only, no text |
| — | — | plugin + `mcp-handler` runtime | no outbound network call; env read: `NODE_ENV`, `REDIS_URL`/`KV_URL` (Redis only for SSE, which the plugin disables by default); `DATABASE_URL` only as text in the dev-only config-editing tool |

## Known vulnerabilities (`npm audit`, new in the tree)

| Package | Severity | Relevant to Trefle |
|---|---|---|
| `@modelcontextprotocol/sdk@1.26.0` (peer of `mcp-handler`, **handles the HTTP transport**) | high | **Yes**: no request-body / JSON-RPC batch limit (< 1.30.1); one request can exhaust memory during validation (< 1.32.0) |
| `@modelcontextprotocol/sdk@1.30.0` (plugin's own copy) | high | Yes for the validation memory issue (< 1.32.0); the others concern the SDK's own bearer auth, OAuth client and experimental tasks, not used |
| `@hono/node-server@1.19.19` | moderate | No: `serveStatic` is not used |

All SDK issues are fixed in `1.32.0`. Even plugin `3.94.2` (SDK 1.32.0) keeps
`mcp-handler@1.1.0`, whose peer pins SDK `1.26.0`.

## Other findings (not security)

- The plugin imports `typescript` at runtime without declaring it: the
  production image must contain it, or loading the endpoint fails.
- Two SDK copies (1.26.0 and 1.30.0) talk to each other through
  `mcp-handler`: version mismatch risk.

## Safeguards (conditions for installing)

1. npm `overrides` in the root `package.json`: `"@modelcontextprotocol/sdk":
   "1.32.0"` for the whole tree (one copy, all published fixes); check with
   `npm ls @modelcontextprotocol/sdk` and `npm audit` (no MCP SDK entry left).
2. Never enable the plugin's `experimental` tools (config, collections, jobs
   editing): they rewrite source files.
3. No create/update/delete tools (lot 1): the `new Function` path stays
   unused.
4. Keep `/api/mcp` behind Cloudflare Access + Caddy and the key check, so
   only authenticated callers reach the SDK's parser; the feature stays off
   (`MCP_ENABLED`) until verified.
5. Verify `typescript` is present in the runtime image (T002), or the
   endpoint will not load.
6. Rescan at every update of the plugin or of the SDK.

## Decision (owner, 2026-12-05)

Install allowed with safeguard 1, then also with the plugin's zod forced to
4.6.7 (its zod 3.25.76 has GHSA-mrhx-c7xc-m3w5, high, fixed only in zod ≥ 4.6.6;
the plugin's 21 tool schemas were checked to convert and parse with zod
4.6.7). After install: one MCP SDK (1.32.0), one zod (4.6.7) in the CMS,
`npm audit` identical to `main` (17 known issues, none from the plugin).

## Limits

Static analysis only: runtime behaviour not observed; packages already in
Trefle's tree were not rescanned; SkillSpector not run (not installed).

## Update to 3.94.2 (rescan, 2026-12-06)

Dependabot #153 (replacing #140) moves Payload 3.92.1 → 3.94.2; the plugin follows Payload's
version (constitution, Principle II).

- Source: `npm pack @payloadcms/plugin-mcp@3.94.2`, shasum
  `306049de6776001a37578446102d2127c1c36b28`, 236 files, no absolute or `..`
  path, no symbolic link.
- **Code identical to 3.92.1**: `diff -r` against the inspected 3.92.1 shows
  one changed file, `package.json`: the version, the `payload` peer/dev
  pin, and `@modelcontextprotocol/sdk` now pinned at 1.32.0 (was 1.30.0) —
  the version the root `overrides` already forced. Same dependencies
  otherwise (`zod ^3.25.50`, `mcp-handler ^1.0.7`, `json-schema-to-zod
  2.6.1`); no install script.
- `audit.pl`: 0 HIGH, 39 MEDIUM, the same as before (long `.map` lines, the
  known `new Function` in `convertCollectionSchemaToZod`).
- Verdict unchanged: **CAUTION**, accepted by the owner for 3.94.2
  (2026-12-06). Root `overrides` kept: `mcp-handler` still peer-pins an older
  SDK, and the plugin's zod 3 still needs replacing with 4.6.7.
