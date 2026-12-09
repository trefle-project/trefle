import { beforeEach, describe, expect, it, vi } from "vitest";

const { ensureEmbedPosters, youtubeIdOf } = await import("../src/lib/blog/video-posters");
const { fakePayload } = await import("./helpers/fake-payload");

/**
 * 024-blog (T072) — YouTube thumbnails fetched once by the server and kept in
 * the media library, so visitors load nothing from Google before « Play ».
 */

const embed = (url: string, extra: Record<string, unknown> = {}) => ({ type: "block", version: 2, fields: { blockType: "embed", url, ...extra } });
const bodyOf = (...children: unknown[]) => ({ root: { type: "root", children } });
const posters = (body: unknown) => (body as { root: { children: { fields: { poster?: unknown } }[] } }).root.children.map((c) => c.fields.poster);

let payload: ReturnType<typeof fakePayload>;
const download = vi.fn(async (url: string) => Buffer.from(`jpeg:${url}`));
const width = vi.fn(async (): Promise<number> => 1280);
const deps = { download, normalise: vi.fn(async (b: Buffer) => b), width };

beforeEach(() => {
  vi.clearAllMocks();
  payload = fakePayload({ media: [] });
});

describe("ensureEmbedPosters", () => {
  it("stores the largest thumbnail once per video and keeps it in each block", async () => {
    const body = bodyOf(embed("https://youtu.be/wdyC0Oad460", { caption: "Mi chui ch'ti" }), embed("https://www.youtube.com/watch?v=wdyC0Oad460"));
    const out = await ensureEmbedPosters(body, payload as never, deps);
    expect(download).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledWith("https://i.ytimg.com/vi/wdyC0Oad460/maxresdefault.jpg");
    const media = payload.db.media!;
    expect(media).toHaveLength(1);
    expect(media[0]).toMatchObject({ alt: "Mi chui ch'ti", altPending: false, mimeType: "image/webp" });
    expect(String(media[0]!.filename)).toMatch(/^youtube-wdyC0Oad460-[0-9a-f]{8}\.webp$/);
    expect(posters(out)).toEqual([media[0]!.id, media[0]!.id]);
    expect(posters(body)).toEqual([undefined, undefined]); // the input is not mutated
  });

  it("falls back to the standard thumbnail when there is no HD one", async () => {
    download.mockRejectedValueOnce(new Error("404"));
    const out = await ensureEmbedPosters(bodyOf(embed("https://youtu.be/wdyC0Oad460")), payload as never, deps);
    expect(download).toHaveBeenLastCalledWith("https://i.ytimg.com/vi/wdyC0Oad460/hqdefault.jpg");
    expect(posters(out)).toEqual([payload.db.media![0]!.id]);
  });

  it("skips YouTube's grey stand-in of a deleted video", async () => {
    width.mockResolvedValueOnce(120).mockResolvedValueOnce(120);
    const body = bodyOf(embed("https://youtu.be/D9swLfQk7UQ"));
    expect(await ensureEmbedPosters(body, payload as never, deps)).toBe(body);
    expect(download).toHaveBeenCalledTimes(2);
    expect(payload.db.media).toHaveLength(0);
  });

  it("reuses a thumbnail already in the library (same id, case-sensitive)", async () => {
    payload = fakePayload({ media: [{ id: 7, filename: "youtube-WDYC0OAD460-11111111.webp" }, { id: 8, filename: "youtube-wdyC0Oad460-22222222.webp" }] });
    const out = await ensureEmbedPosters(bodyOf(embed("https://youtu.be/wdyC0Oad460")), payload as never, deps);
    expect(download).not.toHaveBeenCalled();
    expect(posters(out)).toEqual([8]);
  });

  it("leaves alone a chosen thumbnail, other providers and bodies without video", async () => {
    const body = bodyOf(embed("https://youtu.be/wdyC0Oad460", { poster: 3 }), embed("https://vimeo.com/123"), { type: "paragraph", children: [] });
    expect(await ensureEmbedPosters(body, payload as never, deps)).toBe(body);
    expect(await ensureEmbedPosters(null, payload as never, deps)).toBeNull();
    expect(download).not.toHaveBeenCalled();
  });

  it("keeps the plain « Play » button when YouTube can't be reached", async () => {
    download.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    const body = bodyOf(embed("https://youtu.be/wdyC0Oad460"));
    expect(await ensureEmbedPosters(body, payload as never, deps)).toBe(body);
    expect(payload.db.media).toHaveLength(0);
  });

  it("gives each upload its own context and no request (the storage plugin keeps state in both)", async () => {
    await ensureEmbedPosters(bodyOf(embed("https://youtu.be/wdyC0Oad460"), embed("https://youtu.be/S393_d-On-0")), payload as never, deps);
    const calls = vi.mocked(payload.create).mock.calls.map((c) => c[0] as { context?: unknown; req?: unknown });
    expect(calls).toHaveLength(2);
    expect(calls[0]!.context).not.toBe(calls[1]!.context);
    expect(calls.every((c) => c.req === undefined)).toBe(true);
  });
});

describe("youtubeIdOf", () => {
  it("reads the id of any YouTube address, nothing else", () => {
    expect(youtubeIdOf("https://www.youtube.com/watch?v=S393_d-On-0&t=3")).toBe("S393_d-On-0");
    expect(youtubeIdOf("https://youtu.be/S393_d-On-0")).toBe("S393_d-On-0");
    expect(youtubeIdOf("https://vimeo.com/123")).toBeNull();
    expect(youtubeIdOf(42)).toBeNull();
  });
});
