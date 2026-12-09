import { Secret, TOTP } from "otpauth";
import type { Payload } from "payload";

import { MCP_WINDOWS_SLUG } from "./window-constants";
import { writeActivity } from "../lib/activity";

/**
 * 026-mcp-draft-writes (research R3, FR-002, FR-008) — the second-factor code
 * that opens a write window, checked like `payload-totp` checks a sign-in
 * code, with the same secret, the same settings and the same lockout:
 *
 * - the secret is the member's `totpSecret`, read as the plugin reads it;
 * - SHA1, 6 digits, 30 s, one step either side (the plugin's defaults; Trefle
 *   only changes the issuer);
 * - wrong codes are counted on the plugin's own `totp-attempts` row, counted
 *   before they are checked (atomic increment), with the users collection's
 *   `maxLoginAttempts` / `lockTime`; reaching the limit locks code entry and
 *   the password sign-in alike (`lockUntil` copied to the user), as the
 *   plugin does — a wrong code here and one at sign-in add up. The plugin's
 *   own counter (`countCodeAttempt`) is not exported, hence this copy of its
 *   rules (payload-totp 3.0.6, dist/utilities/codeAttempts.js);
 * - a code is never accepted twice: its time step must be later than the
 *   step of the member's most recent window.
 *
 * With the plugin disabled (`TOTP_DISABLED=1`: dev, e2e, the 019 rollback)
 * no window opens at all: writes fail closed.
 */

const TOTP_ATTEMPTS = "totp-attempts";
const PERIOD_S = 30;

export type CodeCheck =
  | { ok: true; step: number }
  | { ok: false; reason: "wrong" | "used" | "locked" | "no-totp" | "totp-off" };

type AttemptsRow = { id: string; attempts?: number | null; lockUntil?: string | null } | null;
type Auth = { maxLoginAttempts?: number; lockTime?: number };

const isLocked = (row: AttemptsRow, now: number) => Boolean(row?.lockUntil) && new Date(row!.lockUntil!).getTime() > now; // non-null: Boolean(row?.lockUntil) checked first

/** Whether `payload-totp` is on in this configuration. */
export function totpEnabled(payload: Payload): boolean {
  const totp = payload.config.custom?.totp as { pluginOptions?: { disabled?: boolean } } | undefined;
  return Boolean(totp) && totp?.pluginOptions?.disabled !== true;
}

async function findOrCreateAttempts(payload: Payload, userId: string): Promise<AttemptsRow> {
  const find = () => payload.db.findOne({ collection: TOTP_ATTEMPTS as never, where: { id: { equals: userId } } }) as Promise<AttemptsRow>;
  const existing = await find();
  if (existing) return existing;
  try {
    return (await payload.db.create({ collection: TOTP_ATTEMPTS as never, data: { id: userId, attempts: 0 } as never })) as unknown as AttemptsRow;
  } catch {
    return find(); // created in parallel: the primary key refused ours
  }
}

const updateAttempts = (payload: Payload, userId: string, data: Record<string, unknown>) =>
  payload.db.updateOne({ collection: TOTP_ATTEMPTS as never, id: userId, data: data as never }) as Promise<AttemptsRow>;

const lockUser = (payload: Payload, userId: string | number, lockUntil: string | null) =>
  payload.db.updateOne({ collection: "users", id: userId, data: { lockUntil } as never, returning: false });

/** The time step of the member's most recent window (replay check). */
async function lastStep(payload: Payload, userId: string | number): Promise<number> {
  const found = await payload.find({
    collection: MCP_WINDOWS_SLUG,
    where: { member: { equals: userId } },
    sort: "-openedAt",
    depth: 0,
    limit: 1,
    overrideAccess: true,
  });
  return Number((found.docs[0] as { totpStep?: number | null } | undefined)?.totpStep ?? -1);
}

export async function checkWindowCode(
  payload: Payload,
  user: { id: string | number },
  code: string,
  now = Date.now(),
): Promise<CodeCheck> {
  if (!totpEnabled(payload)) return { ok: false, reason: "totp-off" };
  const { totpSecret } = (await payload.findByID({
    collection: "users",
    id: user.id,
    overrideAccess: true,
    showHiddenFields: true,
    select: { totpSecret: true } as never,
    depth: 0,
  })) as { totpSecret?: string | null };
  if (!totpSecret) return { ok: false, reason: "no-totp" };

  const userId = String(user.id);
  const auth = (payload.collections.users.config.auth ?? {}) as Auth;
  const max = auth.maxLoginAttempts ?? 5;
  const lockTime = auth.lockTime ?? 600_000;

  let reset = async () => {};
  if (max > 0) {
    const row = await findOrCreateAttempts(payload, userId);
    if (isLocked(row, now)) return { ok: false, reason: "locked" };
    const counted = await updateAttempts(payload, userId, { attempts: { $inc: 1 } });
    if (typeof counted?.attempts !== "number") return { ok: false, reason: "locked" };
    const attempts = counted.attempts;
    if (isLocked(counted, now)) {
      await updateAttempts(payload, userId, { attempts: 0 });
      return { ok: false, reason: "locked" };
    }
    if (attempts >= max) {
      const lockUntil = new Date(now + lockTime).toISOString();
      await updateAttempts(payload, userId, { attempts: 0, lockUntil });
      await lockUser(payload, user.id, lockUntil);
      await writeActivity(payload, { type: "totp-locked", targetType: "user", targetId: userId, meta: { via: "mcp-window" } });
    }
    if (attempts > max) return { ok: false, reason: "locked" };
    reset = async () => {
      if (attempts === max) {
        await updateAttempts(payload, userId, { attempts: 0, lockUntil: null });
        await lockUser(payload, user.id, null);
      } else {
        await updateAttempts(payload, userId, { attempts: 0 });
      }
    };
  }

  const totp = new TOTP({ algorithm: "SHA1", digits: 6, period: PERIOD_S, secret: Secret.fromBase32(totpSecret) });
  const delta = totp.validate({ token: code.trim(), timestamp: now, window: 1 });
  if (delta === null) return { ok: false, reason: "wrong" };
  const step = Math.floor(now / 1000 / PERIOD_S) + delta;
  if (step <= (await lastStep(payload, user.id))) return { ok: false, reason: "used" };
  await reset();
  return { ok: true, step };
}
