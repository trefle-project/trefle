import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 026-mcp-draft-writes (T019, research R10, FR-005) — what closes a write
 * window besides its member: the key off or revoked, the member deactivated,
 * deleted or with a new role, the second factor reset. Each closes only that
 * key's or member's windows, with its reason.
 */
const close = vi.hoisted(() => vi.fn(async () => 1));
vi.mock("../src/mcp/window", () => ({ closeWindows: close }));

import { closeWindowsOnKeyDelete, closeWindowsOnKeyOff, closeWindowsOnMemberChange, closeWindowsOnMemberDelete } from "../src/hooks/mcp-window-close";
import { resetTotp } from "../src/lib/totp-reset";

const req = { user: { id: 1 }, payload: {} } as never;
const change = (doc: object, previousDoc: object, operation = "update") => ({ doc, previousDoc, operation, req, collection: {}, context: {} }) as never;

beforeEach(() => close.mockClear());

describe("keys", () => {
  it("unticking « Enable API key » closes that key's windows (reason key)", async () => {
    await closeWindowsOnKeyOff(change({ id: 7, label: "Mac", enableAPIKey: false }, { id: 7, enableAPIKey: true }));
    expect(close).toHaveBeenCalledWith({}, { key: { equals: 7 } }, "key", { closedBy: 1, keyLabel: "Mac" });
  });

  it("other key changes, and creation, close nothing", async () => {
    await closeWindowsOnKeyOff(change({ id: 7, enableAPIKey: true, label: "new" }, { id: 7, enableAPIKey: true, label: "old" }));
    await closeWindowsOnKeyOff(change({ id: 7, enableAPIKey: false }, { id: 7, enableAPIKey: false }));
    await closeWindowsOnKeyOff(change({ id: 8, enableAPIKey: false }, {}, "create"));
    expect(close).not.toHaveBeenCalled();
  });

  it("revoking (deleting) a key closes its windows before the delete", async () => {
    await closeWindowsOnKeyDelete({ id: 7, req, collection: {}, context: {} } as never);
    expect(close).toHaveBeenCalledWith({}, { key: { equals: 7 } }, "key", { closedBy: 1 });
  });
});

describe("members", () => {
  it("deactivated, or role changed: their windows close (reason member-change)", async () => {
    await closeWindowsOnMemberChange(change({ id: 5, isActive: false, role: "editor" }, { id: 5, isActive: true, role: "editor" }));
    await closeWindowsOnMemberChange(change({ id: 5, isActive: true, role: "editor" }, { id: 5, isActive: true, role: "admin" }));
    expect(close).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalledWith({}, { member: { equals: 5 } }, "member-change", { closedBy: 1 });
  });

  it("other member changes close nothing", async () => {
    await closeWindowsOnMemberChange(change({ id: 5, isActive: true, role: "editor", name: "B" }, { id: 5, isActive: true, role: "editor", name: "A" }));
    expect(close).not.toHaveBeenCalled();
  });

  it("deleted: their windows close", async () => {
    await closeWindowsOnMemberDelete({ id: 5, req, collection: {}, context: {} } as never);
    expect(close).toHaveBeenCalledWith({}, { member: { equals: 5 } }, "member-change", { closedBy: 1 });
  });
});

describe("second factor reset", () => {
  const payload = () =>
    ({
      update: vi.fn(async () => ({})),
      create: vi.fn(async () => ({})),
      db: { findOne: vi.fn(async () => null), updateOne: vi.fn() },
      logger: { warn: vi.fn() },
    }) as never;

  it("closes the member's windows (reason totp-reset)", async () => {
    const p = payload();
    await resetTotp(p, 5, { actor: 1, via: "admin" });
    expect(close).toHaveBeenCalledWith(p, { member: { equals: 5 } }, "totp-reset", { closedBy: 1 });
  });

  it("a failure to close never fails the reset", async () => {
    close.mockRejectedValueOnce(new Error("db down"));
    const p = payload();
    await expect(resetTotp(p, 5, { via: "ssh" })).resolves.toBeUndefined();
    expect((p as unknown as { logger: { warn: ReturnType<typeof vi.fn> } }).logger.warn).toHaveBeenCalled();
  });
});
