import type { PayloadRequest } from "payload";
import { z } from "zod";

import { FROM_RE, TO_RE } from "../../collections/Redirects";
import { findLiveRedirect, findPendingRedirect, proposeRedirect, redirectOf } from "../pending";
import { asCaller, type McpTool } from "./common";
import { runWrite, toolError, type WriteOutcome } from "./write-common";

/**
 * 026-mcp-draft-writes (T039, contracts/mcp-write-tools.md, FR-014) — an
 * assistant proposes a permanent redirect on a domain. A saved redirect is
 * live at once, so every proposal is a pending change that a member applies
 * (then it is created as theirs) or discards. An old address that already
 * has a redirect, live or pending, on that domain is refused, the existing
 * one named. Deleting or changing a redirect stays human.
 */

const redirectArgs = {
  domain: z.number().int().positive().describe("Domain id (findDomains)"),
  from: z.string().regex(FROM_RE, "a path starting with / (or a WordPress link /?p=123), without spaces or #").describe("The old address, e.g. /old-page or /?p=123"),
  to: z.string().regex(TO_RE, "a path starting with /, without spaces or #").describe("The address it now leads to, e.g. /new-page"),
};

export async function addRedirect(raw: Record<string, unknown>, req: PayloadRequest) {
  const parsed = z.object(redirectArgs).strict().safeParse(raw);
  if (!parsed.success) return toolError(`${parsed.error.issues[0]?.path.join(".") || "input"}: ${parsed.error.issues[0]?.message}`);
  const { domain, from, to } = parsed.data;
  if (from === to) return toolError("from and to are the same address.");

  return runWrite(req, "trefle_add_redirect", async (): Promise<WriteOutcome> => {
    const found = await req.payload.find({ collection: "domains", ...asCaller(req), where: { id: { equals: domain } }, depth: 0, limit: 1 });
    if (!found.docs.length) throw new Error(`Domain ${domain} not found, or not visible to the key's member.`);
    const live = await findLiveRedirect(req.payload, domain, from);
    if (live) throw new Error(`from: ${from} already redirects to ${live.to} on this domain (redirect ${live.id}).`);
    const pending = await findPendingRedirect(req.payload, domain, from);
    if (pending) throw new Error(`from: a redirect from ${from} to ${redirectOf(pending).to} is already waiting for review (pending change ${pending.id}).`);
    const pendingId = await proposeRedirect(req, { domain, from, to });
    return { saved: "pending", type: "redirect", id: null, pendingId, fields: ["from", "to"], extra: { redirect: { domain, from, to } } };
  });
}

export const redirectTools: McpTool[] = [
  {
    name: "trefle_add_redirect",
    description:
      "Proposes a permanent redirect on a domain, from an old address to a new one (both paths starting with /; `from` may be a " +
      "WordPress link /?p=123). Nothing redirects until a member applies it in the admin (the answer gives its review URL). Refused when " +
      "the old address already has a redirect, live or waiting, on that domain. Cannot change or delete redirects. Needs an open write window.",
    parameters: redirectArgs,
    handler: async (args, req) => addRedirect(args, req),
  },
];
