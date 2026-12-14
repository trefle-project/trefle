/**
 * 023-admin-i18n (T006) — finds Payload texts that are not `{ fr, en }`.
 * Shared by admin-labels-config.test.ts and mcp-keys.test.ts (025).
 */
export type Node = { [key: string]: unknown };
export const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);

/** `null` when `value` is translated (or absent), else what is wrong with it. */
export function problem(value: unknown): string | null {
  if (value === undefined || value === false || typeof value === "function") return null;
  if (typeof value === "string") return `plain string « ${value} »`;
  if (isNode(value)) {
    const missing = ["fr", "en"].filter((lang) => typeof value[lang] !== "string" || !(value[lang] as string).trim());
    return missing.length ? `missing ${missing.join(", ")}` : null;
  }
  return null;
}

/** A named field the admin shows with its own label. */
function needsLabel(f: Node): boolean {
  if (typeof f.name !== "string" || ["ui", "tabs", "row", "collapsible"].includes(String(f.type))) return false;
  if (f.hidden === true) return false;
  const admin = isNode(f.admin) ? f.admin : {};
  if (admin.hidden === true) return false;
  return !(isNode(admin.components) && admin.components.Field);
}

/** Every untranslated text in a field list, with its path. */
export function untranslated(fields: unknown[], path: string, requireLabels = true): string[] {
  const out: string[] = [];
  const check = (value: unknown, where: string) => {
    const p = problem(value);
    if (p) out.push(`${where}: ${p}`);
  };
  for (const f of fields) {
    if (!isNode(f)) continue;
    const at = `${path}.${(f.name as string | undefined) ?? f.type}`;
    check(f.label, `${at} label`);
    // A named field shown in the admin with no label gets Payload's English
    // one, built from its name (« Published At »), in both languages.
    if (requireLabels && needsLabel(f) && f.label === undefined) out.push(`${at} label: missing (Payload would show « ${String(f.name)} » in English)`);
    if (isNode(f.labels)) for (const k of ["singular", "plural"]) check(f.labels[k], `${at} labels.${k}`);
    if (isNode(f.admin)) {
      check(f.admin.description, `${at} description`);
      check(f.admin.placeholder, `${at} placeholder`);
    }
    if (Array.isArray(f.options)) for (const o of f.options) if (isNode(o)) check(o.label, `${at} option ${String(o.value)}`);
    if (Array.isArray(f.fields)) out.push(...untranslated(f.fields, at, requireLabels));
    if (Array.isArray(f.tabs)) {
      for (const t of f.tabs) {
        if (!isNode(t)) continue;
        const tab = `${at}[${(t.name as string | undefined) ?? JSON.stringify(t.label)}]`;
        check(t.label, `${tab} label`);
        check(t.description, `${tab} description`);
        out.push(...untranslated((t.fields as unknown[]) ?? [], tab, requireLabels));
      }
    }
    if (Array.isArray(f.blocks)) for (const b of f.blocks) if (isNode(b)) out.push(...untranslated((b.fields as unknown[]) ?? [], `${at}.${String(b.slug)}`, requireLabels));
  }
  return out;
}
