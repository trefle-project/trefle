// Tests for cla.cjs: node --test .github/scripts/cla.test.cjs
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const cla = require("./cla.cjs");

const repo = { owner: "acme", repo: "trefle" };
const commit = (sha, author, name = "Someone") => ({ sha, author, commit: { author: { name } } });
const alice = { id: 1, login: "alice" };
const bob = { id: 2, login: "bob" };
const owner = { id: 9, login: "maintainer" };

test("the signing sentence ignores case, spaces and a final full stop", () => {
  assert.ok(cla.isSignComment("I have read the CLA Document and I hereby sign the CLA"));
  assert.ok(cla.isSignComment("  i have read the cla document   and I hereby sign the CLA.  "));
  assert.ok(!cla.isSignComment("I have read the CLA Document and I hereby sign the CLA, thanks"));
  assert.ok(!cla.isSignComment("Quote: I have read the CLA Document and I hereby sign the CLA"));
  assert.ok(cla.isRecheck(" Recheck "));
});

test("authors: one per account; commits with no linked account are reported apart", () => {
  const { users, unlinked } = cla.authorsOf([commit("aaaaaaa1", alice), commit("bbbbbbb2", alice), commit("ccccccc3", null, "Ghost")]);
  assert.deepEqual(users, [alice]);
  assert.deepEqual(unlinked, [{ sha: "ccccccc", name: "Ghost" }]);
});

test("evaluate: signed and allowlisted authors pass; others are listed", () => {
  const signatures = { signedContributors: [{ id: 1, name: "alice" }] };
  const base = { files: [], signatures, allowlist: "dependabot[bot], Maintainer", prAuthor: "alice" };
  assert.equal(cla.evaluate({ ...base, commits: [commit("1", alice), commit("2", owner)] }).ok, true);
  const r = cla.evaluate({ ...base, commits: [commit("1", alice), commit("2", bob)] });
  assert.equal(r.ok, false);
  assert.deepEqual(r.unsigned, [bob]);
  assert.equal(cla.evaluate({ ...base, commits: [commit("1", null, "Ghost")] }).ok, false);
});

test("evaluate: CI changes from an outside account fail, from an allowlisted one pass", () => {
  const args = { commits: [commit("1", alice)], signatures: { signedContributors: [{ id: 1 }] }, allowlist: "maintainer,dependabot[bot]" };
  const files = [{ filename: ".github/workflows/cla-request.yml" }, { filename: "README.md" }];
  const outside = cla.evaluate({ ...args, files, prAuthor: "alice" });
  assert.equal(outside.ok, false);
  assert.deepEqual(outside.ciFiles, [".github/workflows/cla-request.yml"]);
  assert.equal(cla.evaluate({ ...args, files, prAuthor: "dependabot[bot]" }).ok, true);
});

test("withSignature never records the same account twice", () => {
  const file = { signedContributors: [{ id: 1, name: "alice" }] };
  assert.equal(cla.withSignature(file, { id: 1, name: "alice" }), file);
  assert.equal(cla.withSignature(file, { id: 2, name: "bob" }).signedContributors.length, 2);
});

test("the report tells what to do: sentence, unlinked e-mail, CI files", () => {
  const out = cla.report({ ok: false, unsigned: [bob], unlinked: [{ sha: "ccccccc", name: "Ghost" }], ciFiles: [".github/x.yml"] }, repo);
  assert.equal(out.conclusion, "failure");
  assert.match(out.summary, /@bob/);
  assert.match(out.summary, new RegExp(cla.SIGN_PHRASE));
  assert.match(out.summary, /https:\/\/github\.com\/acme\/trefle\/blob\/main\/CLA\.md/);
  assert.match(out.summary, /ccccccc \(Ghost\)/);
  assert.match(out.summary, /\.github\/x\.yml/);
  assert.equal(cla.report({ ok: true }, repo).conclusion, "success");
});

/** A fake GitHub client: the API calls run() makes, over an in-memory repository. */
function fakeGithub({ pr, commits, files = [], signatures = { signedContributors: [] }, comments = [], openPulls = [] }) {
  const state = { signatures, sha: "s0", checks: [], comments: [...comments], writes: 0 };
  const github = {
    paginate: async (fn, args) => (await fn(args)).data,
    rest: {
      pulls: {
        get: async () => ({ data: pr }),
        listCommits: async () => ({ data: commits }),
        listFiles: async () => ({ data: files }),
        list: async () => ({ data: openPulls }),
      },
      repos: {
        getContent: async () => ({
          data: { sha: state.sha, content: Buffer.from(JSON.stringify(state.signatures)).toString("base64") },
        }),
        createOrUpdateFileContents: async ({ content, sha, branch, path }) => {
          assert.equal(branch, "cla-signatures");
          assert.equal(path, "signatures/version1/cla.json");
          assert.equal(sha, state.sha);
          state.signatures = JSON.parse(Buffer.from(content, "base64").toString("utf8"));
          state.sha = `s${++state.writes}`;
          return { data: {} };
        },
      },
      checks: { create: async (args) => state.checks.push(args) },
      issues: {
        listComments: async () => ({ data: state.comments }),
        createComment: async ({ body }) => state.comments.push({ id: 100 + state.comments.length, user: { type: "Bot" }, body }),
        updateComment: async ({ comment_id, body }) => {
          state.comments.find((c) => c.id === comment_id).body = body;
        },
      },
    },
  };
  return { github, state };
}

const core = { info: () => {} };
const pr = { number: 7, state: "open", head: { sha: "head7" }, user: { login: "bob" } };

test("run, workflow_run from a fork: finds the pull request, fails the check, asks once in a comment", async () => {
  const { github, state } = fakeGithub({ pr, commits: [commit("1", bob)], openPulls: [{ number: 7, head: { sha: "head7" } }] });
  const context = {
    repo,
    eventName: "workflow_run",
    payload: { workflow_run: { pull_requests: [], head_sha: "head7", head_branch: "patch-1", head_repository: { owner: { login: "bob" } } } },
  };
  await cla.run({ github, context, core, allowlist: "maintainer" });
  assert.equal(state.checks.length, 1);
  assert.equal(state.checks[0].name, "cla");
  assert.equal(state.checks[0].head_sha, "head7");
  assert.equal(state.checks[0].conclusion, "failure");
  assert.equal(state.comments.length, 1);
  await cla.run({ github, context, core, allowlist: "maintainer" });
  assert.equal(state.comments.length, 1, "the same comment is kept, not a second one");
});

test("run, signing comment: records the signature, passes the check, thanks in the same comment", async () => {
  const { github, state } = fakeGithub({ pr, commits: [commit("1", bob)], comments: [{ id: 50, user: { type: "Bot" }, body: `${cla.MARKER}\nold` }] });
  const context = {
    repo,
    eventName: "issue_comment",
    payload: {
      repository: { id: 42 },
      issue: { number: 7, pull_request: {} },
      comment: { id: 3, body: cla.SIGN_PHRASE, user: bob, created_at: "2026-12-09T10:00:00Z" },
    },
  };
  await cla.run({ github, context, core, allowlist: "maintainer" });
  assert.deepEqual(state.signatures.signedContributors, [
    { name: "bob", id: 2, comment_id: 3, created_at: "2026-12-09T10:00:00Z", repoId: 42, pullRequestNo: 7 },
  ]);
  assert.equal(state.checks.at(-1).conclusion, "success");
  assert.equal(state.comments.length, 1);
  assert.match(state.comments[0].body, /Thank you/);
});

test("run, signing comment from someone who is not an author: no signature recorded", async () => {
  const { github, state } = fakeGithub({ pr, commits: [commit("1", bob)] });
  const context = {
    repo,
    eventName: "issue_comment",
    payload: { repository: { id: 42 }, issue: { number: 7, pull_request: {} }, comment: { id: 4, body: cla.SIGN_PHRASE, user: alice } },
  };
  await cla.run({ github, context, core, allowlist: "maintainer" });
  assert.equal(state.writes, 0);
  assert.equal(state.checks.at(-1).conclusion, "failure");
});

test("run ignores other comments and comments on issues", async () => {
  const { github, state } = fakeGithub({ pr, commits: [commit("1", bob)] });
  for (const payload of [
    { issue: { number: 7, pull_request: {} }, comment: { body: "Looks good" } },
    { issue: { number: 7 }, comment: { body: cla.SIGN_PHRASE } },
  ]) {
    await cla.run({ github, context: { repo, eventName: "issue_comment", payload }, core, allowlist: "" });
  }
  assert.equal(state.checks.length, 0);
});
