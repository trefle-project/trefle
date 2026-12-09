import path from "node:path";
import { Worker } from "node:worker_threads";

import type { ExportRequest, ExportResponse, FoundBlock } from "./gjs-export.worker";
import type { ComponentJson } from "./page-texts";

/**
 * 026-mcp-draft-writes (research R8) — re-export a page's HTML and CSS from
 * its `projectData` with GrapesJS, as the editor would save them.
 *
 * One worker thread (gjs-export.worker.ts), started on first use and stopped
 * after a minute without calls; calls run one at a time. A call that takes
 * more than 10 s stops the worker (the next call starts a new one). The
 * worker file is found from the process's directory, `apps/cms` in dev, in
 * tests and in the image (`npm run --workspace @trefle/cms start`), and
 * loaded through tsx, which the image carries (Dockerfile: full workspace
 * `node_modules`).
 */
export type Exported = { html: string; css: string };
/** `difference`: null when the export is the page as stored, else where they first differ. */
export type ExportedAndCompared = Exported & { difference: string | null };

const TIMEOUT_MS = 10_000;
const IDLE_MS = 60_000;

export const WORKER_FILE = path.join(process.cwd(), "src/mcp/gjs-export.worker.ts");

type Pending = { resolve: (r: ExportResponse) => void; reject: (e: Error) => void };
type Request = ExportRequest extends infer R ? (R extends unknown ? Omit<R, "id"> : never) : never;
type Answer<Op extends Request["op"]> = Extract<ExportResponse, { op: Op }>;

let worker: Worker | null = null;
let ready: Promise<Worker> | null = null;
let idle: NodeJS.Timeout | null = null;
let seq = 0;
const pending = new Map<number, Pending>();
let queue: Promise<unknown> = Promise.resolve();

function stop(reason = "the export worker stopped") {
  if (idle) clearTimeout(idle);
  idle = null;
  const w = worker;
  worker = null;
  ready = null;
  for (const p of pending.values()) p.reject(new Error(reason));
  pending.clear();
  void w?.terminate();
}

function start(): Promise<Worker> {
  if (ready) return ready;
  const w = new Worker(WORKER_FILE, { execArgv: ["--import", "tsx"] });
  worker = w;
  w.unref();
  ready = new Promise<Worker>((resolve, reject) => {
    w.on("message", (m: ExportResponse | { ready: true }) => {
      if ("ready" in m) return resolve(w);
      const p = pending.get(m.id);
      pending.delete(m.id);
      p?.resolve(m);
    });
    const fail = (err: Error) => {
      reject(err);
      if (worker === w) stop(err.message);
    };
    w.once("error", fail);
    w.once("exit", () => fail(new Error("the export worker stopped")));
  });
  // Callers handle the rejection; never an unhandled one.
  ready.catch(() => {});
  return ready;
}

async function run<R extends Request>(request: R): Promise<Answer<R["op"]>> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      stop("the page export took too long");
      reject(new Error("the page export took too long"));
    }, TIMEOUT_MS);
  });
  try {
    const answer = start().then(
      (w) =>
        new Promise<ExportResponse>((resolve, reject) => {
          const id = ++seq;
          pending.set(id, { resolve, reject });
          w.postMessage({ id, ...request } as ExportRequest);
        }),
    );
    const out = await Promise.race([answer, timeout]);
    if ("error" in out) throw new Error(out.error);
    return out as Answer<R["op"]>;
  } finally {
    clearTimeout(timer);
    if (idle) clearTimeout(idle);
    if (worker) idle = setTimeout(stop, IDLE_MS).unref();
  }
}

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job);
  queue = next.catch(() => {});
  return next;
}

/** The page's `html` and `css` as the editor would export them. Throws if the export fails or takes over 10 s. */
export function exportPage(projectData: Record<string, unknown>): Promise<Exported> {
  return enqueue(async () => {
    const out = await run({ op: "export", projectData });
    return { html: out.html, css: out.css };
  });
}

/**
 * The export, and whether it is the page as stored (`html`, `css`): the
 * fidelity gate. What is not a difference: gjs-export.worker.ts, `exportDifference`.
 */
export function exportAndCompare(projectData: Record<string, unknown>, stored: Exported): Promise<ExportedAndCompared> {
  return enqueue(async () => {
    const out = await run({ op: "export", projectData, stored });
    return { html: out.html, css: out.css, difference: out.difference ?? null };
  });
}

/** The page's text blocks (page-texts.ts), and the fidelity gate's answer. */
export function listTextBlocks(projectData: Record<string, unknown>, stored: Exported): Promise<{ blocks: FoundBlock[]; difference: string | null }> {
  return enqueue(async () => {
    const out = await run({ op: "list", projectData, stored });
    return { blocks: out.blocks, difference: out.difference ?? null };
  });
}

export type Patched = Exported & { projectData: Record<string, unknown>; missing: string[]; difference: string | null };

/**
 * The page with these blocks' contents replaced: its new projectData (as
 * the editor saves it), html and css; the paths not found; and the gate's
 * answer for the page before the change.
 */
export function patchTextBlocks(
  projectData: Record<string, unknown>,
  stored: Exported,
  changes: { path: string; components: ComponentJson[] }[],
): Promise<Patched> {
  return enqueue(async () => {
    const out = await run({ op: "patch", projectData, stored, changes });
    return { html: out.html, css: out.css, projectData: out.projectData, missing: out.missing, difference: out.difference ?? null };
  });
}

/** Stops the worker now (tests, scripts). */
export function stopExportWorker() {
  stop();
}
