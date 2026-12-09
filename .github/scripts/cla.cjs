// Contributor License Agreement check (CLA.md), run by .github/workflows/cla.yml
// with actions/github-script. It replaces contributor-assistant/github-action
// (archived) and never needs `pull_request_target`:
//
// - cla-request.yml runs on `pull_request` and does nothing; when it completes,
//   cla.yml runs on `workflow_run` from the DEFAULT branch, with a write token.
//   A pull request cannot change the code that judges it: if it edits or
//   removes cla-request.yml, no check is posted and the required `cla` check
//   stays missing (fail closed).
// - Signing: the contributor comments the sentence below on the pull request;
//   cla.yml runs on `issue_comment`, records the signature and posts the
//   check again. `recheck` posts it again without signing.
// - Signatures stay where the old action kept them, in its format:
//   signatures/version1/cla.json on the `cla-signatures` branch.
//
// Nothing here checks out or runs the pull request's code: commits, authors
// and files are read through the API.
"use strict";

const SIGN_PHRASE = "I have read the CLA Document and I hereby sign the CLA";
const CHECK_NAME = "cla";
const MARKER = "<!-- trefle-cla -->";
const SIGNATURES_BRANCH = "cla-signatures";
const SIGNATURES_PATH = "signatures/version1/cla.json";
const CLA_URL = (repo) => `https://github.com/${repo.owner}/${repo.repo}/blob/main/CLA.md`;

/** Case, runs of spaces and a final full stop do not matter. */
const normalize = (text) =>
  String(text ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\.$/, "")
    .toLowerCase();
const isSignComment = (body) => normalize(body) === normalize(SIGN_PHRASE);
const isRecheck = (body) => normalize(body) === "recheck";

const parseAllowlist = (text) =>
  String(text ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

/**
 * Who must have signed: the GitHub account of each commit's author. A commit
 * whose author e-mail is linked to no GitHub account cannot be matched to a
 * signature: it is reported apart.
 */
function authorsOf(commits) {
  const users = new Map();
  const unlinked = [];
  for (const c of commits) {
    if (c.author && typeof c.author.id === "number") {
      users.set(c.author.id, { id: c.author.id, login: c.author.login });
    } else {
      unlinked.push({ sha: String(c.sha).slice(0, 7), name: c.commit?.author?.name ?? "unknown" });
    }
  }
  return { users: [...users.values()], unlinked };
}

/** The pull request's verdict, from its commits, the signature file and the allowlist. */
function evaluate({ commits, files, signatures, allowlist, prAuthor }) {
  const allowed = new Set(parseAllowlist(allowlist));
  const signedIds = new Set((signatures.signedContributors ?? []).map((s) => s.id));
  const { users, unlinked } = authorsOf(commits);
  const unsigned = users.filter((u) => !allowed.has(String(u.login).toLowerCase()) && !signedIds.has(u.id));
  // A pull request that changes the CI from an outside account could add its
  // own job named `cla`: it needs the maintainer, whatever its signatures.
  const ciFiles = allowed.has(String(prAuthor ?? "").toLowerCase())
    ? []
    : files.map((f) => f.filename).filter((name) => name.startsWith(".github/"));
  return { unsigned, unlinked, ciFiles, ok: unsigned.length === 0 && unlinked.length === 0 && ciFiles.length === 0 };
}

/** The file with one more signature (the same account never twice). */
function withSignature(file, entry) {
  const list = file.signedContributors ?? [];
  if (list.some((s) => s.id === entry.id)) return file;
  return { ...file, signedContributors: [...list, entry] };
}

function report(result, repo) {
  if (result.ok) {
    return { conclusion: "success", title: "CLA signed", summary: "Every author of this pull request has signed the CLA." };
  }
  const lines = [];
  if (result.unsigned.length) {
    lines.push(
      `Not signed yet: ${result.unsigned.map((u) => `@${u.login}`).join(", ")}.`,
      "",
      `Read the [Contributor License Agreement](${CLA_URL(repo)}), then post this comment on the pull request:`,
      "",
      "```",
      SIGN_PHRASE,
      "```",
    );
  }
  if (result.unlinked.length) {
    lines.push(
      "",
      `Commits whose author e-mail is linked to no GitHub account: ${result.unlinked.map((c) => `${c.sha} (${c.name})`).join(", ")}.`,
      "Add that e-mail to your GitHub account (Settings → Emails), or amend the commits with an e-mail it has, then comment `recheck`.",
    );
  }
  if (result.ciFiles.length) {
    lines.push("", `This pull request changes CI files (${result.ciFiles.join(", ")}): the maintainer reviews and merges those changes.`);
  }
  return { conclusion: "failure", title: "CLA not signed", summary: lines.join("\n") };
}

const commentBody = (result, repo) =>
  result.ok
    ? `${MARKER}\nThank you: every author of this pull request has signed the CLA.`
    : `${MARKER}\n${report(result, repo).summary}`;

async function readSignatures(github, repo) {
  try {
    const { data } = await github.rest.repos.getContent({ ...repo, path: SIGNATURES_PATH, ref: SIGNATURES_BRANCH });
    return { file: JSON.parse(Buffer.from(data.content, "base64").toString("utf8")), sha: data.sha };
  } catch (error) {
    if (error.status === 404) return { file: { signedContributors: [] }, sha: undefined };
    throw error;
  }
}

/** Records one signature; re-reads and retries when another run wrote first. */
async function sign(github, repo, entry) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { file, sha } = await readSignatures(github, repo);
    const next = withSignature(file, entry);
    if (next === file) return file;
    try {
      await github.rest.repos.createOrUpdateFileContents({
        ...repo,
        branch: SIGNATURES_BRANCH,
        path: SIGNATURES_PATH,
        sha,
        message: `@${entry.name} has signed the CLA in #${entry.pullRequestNo}`,
        content: Buffer.from(`${JSON.stringify(next, null, 2)}\n`).toString("base64"),
      });
      return next;
    } catch (error) {
      if (error.status !== 409 && error.status !== 422) throw error;
    }
  }
  throw new Error("could not record the signature: the signature file kept changing");
}

/** The pull request a `workflow_run` was for (its list is empty for forks). */
async function pullFromRun(github, repo, run) {
  if (run.pull_requests?.length) return run.pull_requests[0].number;
  const owner = run.head_repository?.owner?.login;
  if (!owner || !run.head_branch) return null;
  const { data } = await github.rest.pulls.list({ ...repo, state: "open", head: `${owner}:${run.head_branch}`, per_page: 10 });
  return data.find((p) => p.head.sha === run.head_sha)?.number ?? null;
}

async function upsertComment(github, repo, number, body, needed) {
  const comments = await github.paginate(github.rest.issues.listComments, { ...repo, issue_number: number, per_page: 100 });
  const mine = comments.find((c) => c.user?.type === "Bot" && c.body?.startsWith(MARKER));
  if (mine) {
    if (mine.body !== body) await github.rest.issues.updateComment({ ...repo, comment_id: mine.id, body });
  } else if (needed) {
    await github.rest.issues.createComment({ ...repo, issue_number: number, body });
  }
}

async function run({ github, context, core, allowlist }) {
  const repo = context.repo;
  const { payload } = context;
  let number;
  let signer = null;

  if (context.eventName === "workflow_run") {
    number = await pullFromRun(github, repo, payload.workflow_run);
    if (!number) return core.info("No open pull request for this run: nothing to check.");
  } else if (context.eventName === "issue_comment") {
    if (!payload.issue?.pull_request) return core.info("Not a pull request comment.");
    const body = payload.comment?.body;
    if (!isSignComment(body) && !isRecheck(body)) return core.info("Neither the signing sentence nor `recheck`.");
    number = payload.issue.number;
    if (isSignComment(body)) signer = payload.comment;
  } else {
    return core.info(`Event ${context.eventName} is not handled.`);
  }

  const { data: pr } = await github.rest.pulls.get({ ...repo, pull_number: number });
  if (pr.state !== "open") return core.info(`#${number} is not open.`);
  const commits = await github.paginate(github.rest.pulls.listCommits, { ...repo, pull_number: number, per_page: 100 });
  const files = await github.paginate(github.rest.pulls.listFiles, { ...repo, pull_number: number, per_page: 100 });
  let { file: signatures } = await readSignatures(github, repo);
  const input = { commits, files, allowlist, prAuthor: pr.user?.login };

  if (signer) {
    const pending = evaluate({ ...input, signatures }).unsigned;
    if (pending.some((u) => u.id === signer.user.id)) {
      signatures = await sign(github, repo, {
        name: signer.user.login,
        id: signer.user.id,
        comment_id: signer.id,
        created_at: signer.created_at,
        repoId: payload.repository.id,
        pullRequestNo: number,
      });
      core.info(`Signature of @${signer.user.login} recorded.`);
    } else {
      core.info(`@${signer.user.login} has nothing to sign on #${number}.`);
    }
  }

  const result = evaluate({ ...input, signatures });
  const out = report(result, repo);
  await github.rest.checks.create({
    ...repo,
    name: CHECK_NAME,
    head_sha: pr.head.sha,
    status: "completed",
    conclusion: out.conclusion,
    output: { title: out.title, summary: out.summary },
  });
  await upsertComment(github, repo, number, commentBody(result, repo), !result.ok);
  core.info(`#${number}: ${out.title}.`);
}

module.exports = {
  SIGN_PHRASE,
  MARKER,
  normalize,
  isSignComment,
  isRecheck,
  parseAllowlist,
  authorsOf,
  evaluate,
  withSignature,
  report,
  commentBody,
  pullFromRun,
  run,
};
