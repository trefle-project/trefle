import { Secret, TOTP } from "otpauth";
import { beforeEach, describe, expect, it } from "vitest";

import { checkWindowCode } from "../src/mcp/window-code";

/**
 * 026-mcp-draft-writes (T014, research R3) — the code that opens a write
 * window: the member's own TOTP secret and settings, the plugin's lockout
 * shared with sign-in, no replay, nothing at all when the second factor is
 * off.
 */
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const NOW = Date.UTC(2026, 11, 8, 15, 0, 10);
const codeAt = (t: number) => new TOTP({ algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(SECRET) }).generate({ timestamp: t });
const STEP = Math.floor(NOW / 30_000);

type Row = { id: string; attempts: number; lockUntil: string | null };
let attempts: Map<string, Row>;
let userLock: string | null;
let windows: { member: number; totpStep: number }[];
let activity: string[];

const fakePayload = (opts: { totp?: boolean; secret?: string | null; max?: number } = {}) =>
  ({
    config: { custom: opts.totp === false ? { totp: { pluginOptions: { disabled: true } } } : { totp: { pluginOptions: {} } } },
    collections: { users: { config: { auth: { maxLoginAttempts: opts.max ?? 3, lockTime: 60_000 } } } },
    findByID: async () => ({ totpSecret: opts.secret === undefined ? SECRET : opts.secret }),
    find: async () => ({ docs: windows.length ? [windows[windows.length - 1]] : [] }),
    create: async ({ data }: { data: { type: string } }) => {
      activity.push(data.type);
      return data;
    },
    logger: { warn: () => {} },
    db: {
      findOne: async ({ where }: { where: { id: { equals: string } } }) => attempts.get(where.id.equals) ?? null,
      create: async ({ data }: { data: Row }) => {
        const row = { ...data, lockUntil: null };
        attempts.set(data.id, row);
        return row;
      },
      updateOne: async ({ collection, id, data }: { collection: string; id: string; data: Record<string, unknown> }) => {
        if (collection === "users") {
          userLock = data.lockUntil as string | null;
          return null;
        }
        const row = attempts.get(String(id))!; // test data: created by findOrCreateAttempts before any update
        const inc = data.attempts as { $inc?: number } | number | undefined;
        if (typeof inc === "object" && inc?.$inc) row.attempts += inc.$inc;
        else if (typeof inc === "number") row.attempts = inc;
        if ("lockUntil" in data) row.lockUntil = data.lockUntil as string | null;
        return { ...row };
      },
    },
  }) as never;

beforeEach(() => {
  attempts = new Map();
  userLock = null;
  windows = [];
  activity = [];
});

const member = { id: 1 };

describe("checkWindowCode", () => {
  it("accepts the current code, and the previous and next ones (one step either side)", async () => {
    expect(await checkWindowCode(fakePayload(), member, codeAt(NOW), NOW)).toEqual({ ok: true, step: STEP });
    expect(await checkWindowCode(fakePayload(), member, codeAt(NOW - 30_000), NOW)).toEqual({ ok: true, step: STEP - 1 });
    expect(await checkWindowCode(fakePayload(), member, codeAt(NOW + 30_000), NOW)).toEqual({ ok: true, step: STEP + 1 });
  });

  it("refuses a wrong code and counts it; a right one resets the count", async () => {
    expect(await checkWindowCode(fakePayload(), member, "000000", NOW)).toEqual({ ok: false, reason: "wrong" });
    expect(attempts.get("1")?.attempts).toBe(1);
    await checkWindowCode(fakePayload(), member, codeAt(NOW), NOW);
    expect(attempts.get("1")?.attempts).toBe(0);
  });

  it("the limit locks code entry and sign-in (lockUntil copied), logged once; a right code is then refused", async () => {
    for (let i = 0; i < 3; i++) await checkWindowCode(fakePayload(), member, "000000", NOW);
    expect(attempts.get("1")?.lockUntil).not.toBeNull();
    expect(userLock).toBe(attempts.get("1")?.lockUntil);
    expect(activity).toEqual(["totp-locked"]);
    expect(await checkWindowCode(fakePayload(), member, codeAt(NOW), NOW)).toEqual({ ok: false, reason: "locked" });
  });

  it("shares the count with sign-in: wrong codes already on the row count", async () => {
    attempts.set("1", { id: "1", attempts: 2, lockUntil: null });
    await checkWindowCode(fakePayload(), member, "000000", NOW);
    expect(userLock).not.toBeNull();
  });

  it("the last allowed attempt, when right, lifts the lock it set", async () => {
    attempts.set("1", { id: "1", attempts: 2, lockUntil: null });
    expect(await checkWindowCode(fakePayload(), member, codeAt(NOW), NOW)).toMatchObject({ ok: true });
    expect(attempts.get("1")).toMatchObject({ attempts: 0, lockUntil: null });
    expect(userLock).toBeNull();
  });

  it("refuses a code whose step was already used to open a window", async () => {
    windows.push({ member: 1, totpStep: STEP });
    expect(await checkWindowCode(fakePayload(), member, codeAt(NOW), NOW)).toEqual({ ok: false, reason: "used" });
    expect(await checkWindowCode(fakePayload(), member, codeAt(NOW + 30_000), NOW)).toMatchObject({ ok: true });
  });

  it("no secret enrolled, or the second factor off: no window at all", async () => {
    expect(await checkWindowCode(fakePayload({ secret: null }), member, codeAt(NOW), NOW)).toEqual({ ok: false, reason: "no-totp" });
    expect(await checkWindowCode(fakePayload({ totp: false }), member, codeAt(NOW), NOW)).toEqual({ ok: false, reason: "totp-off" });
    expect(attempts.size).toBe(0);
  });
});
