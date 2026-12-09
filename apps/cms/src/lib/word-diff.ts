/**
 * 026-mcp-draft-writes (T033) — a word diff for the review of an assistant's
 * change (article body as Markdown, page texts): longest common subsequence
 * on words, after trimming the common start and end. Beyond `maxCells`
 * (words × words of the middle part) it gives up and returns the two middles
 * as one removal and one addition, so a huge rewrite never blocks the admin.
 *
 * No dependency: whitespace is kept with the word before it, so joining the
 * parts of one side gives that side back exactly.
 */

export type DiffPart = { op: "same" | "removed" | "added"; text: string };

/** Words with their trailing whitespace (and any leading whitespace on the first). */
export function words(text: string): string[] {
  return text.match(/^\s+|\S+\s*/g) ?? [];
}

function push(out: DiffPart[], op: DiffPart["op"], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.op === op) last.text += text;
  else out.push({ op, text });
}

export function wordDiff(before: string, after: string, maxCells = 4_000_000): DiffPart[] {
  const a = words(before);
  const b = words(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const out: DiffPart[] = [];
  push(out, "same", a.slice(0, start).join(""));
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);

  if (midA.length * midB.length > maxCells) {
    push(out, "removed", midA.join(""));
    push(out, "added", midB.join(""));
  } else {
    // lcs[i][j]: common words of midA[i..] and midB[j..], in one flat array.
    const n = midA.length;
    const m = midB.length;
    const lcs = new Uint32Array((n + 1) * (m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        lcs[i * (m + 1) + j] = midA[i] === midB[j] ? lcs[(i + 1) * (m + 1) + j + 1]! + 1 : Math.max(lcs[(i + 1) * (m + 1) + j]!, lcs[i * (m + 1) + j + 1]!);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (midA[i] === midB[j]) {
        push(out, "same", midA[i]!);
        i++;
        j++;
      } else if (lcs[(i + 1) * (m + 1) + j]! >= lcs[i * (m + 1) + j + 1]!) push(out, "removed", midA[i++]!);
      else push(out, "added", midB[j++]!);
    }
    while (i < n) push(out, "removed", midA[i++]!);
    while (j < m) push(out, "added", midB[j++]!);
  }

  push(out, "same", a.slice(endA).join(""));
  return out;
}
