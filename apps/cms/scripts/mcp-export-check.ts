/**
 * 026-mcp-draft-writes (T043) — does the server's export give back every
 * page's stored HTML and CSS? Read-only: lists the pages whose export of the
 * unchanged `projectData` differs (those are refused for text writes until
 * they are saved once in the editor).
 *
 *   npm --workspace @trefle/cms run mcp:export-check [-- --diff]
 */
import { getPayload } from "payload";

import config from "../src/payload.config";
import { exportAndCompare, stopExportWorker } from "../src/mcp/gjs-export";

async function main(): Promise<number> {
  const showDiff = process.argv.includes("--diff");
  const payload = await getPayload({ config });
  const pages = await payload.find({ collection: "pages", limit: 0, depth: 0, pagination: false, overrideAccess: true, draft: true });
  let same = 0;
  const bad: string[] = [];
  for (const page of pages.docs) {
    const b = (page as { builder?: { projectData?: Record<string, unknown> | null; html?: string | null; css?: string | null } }).builder;
    if (!b?.projectData || !Object.keys(b.projectData).length) continue;
    const t0 = Date.now();
    try {
      const stored = { html: b.html ?? "", css: b.css ?? "" };
      const out = await exportAndCompare(b.projectData, stored);
      if (out.difference === null) same++;
      else {
        bad.push(String(page.id));
        if (showDiff) console.log(`page ${page.id} (${Date.now() - t0} ms)\n  ${out.difference}`);
      }
    } catch (err) {
      bad.push(`${page.id} (error: ${(err as Error).message})`);
    }
  }
  console.log(`${same} page(s) export as stored; ${bad.length} differ${bad.length ? ": " + bad.join(", ") : ""}`);
  return 0;
}

main()
  .then((code) => {
    stopExportWorker();
    process.exit(code);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
