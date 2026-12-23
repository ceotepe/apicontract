import { messages } from "./messages.js";

const place = (where) => where?.replace(/^.*\((.*)\)$/, "$1") ?? "";

export function toText({ causes, changes, routes }, { all = false, lang } = {}) {
  const say = messages(lang);
  const out = [say.observed(routes.length)];
  for (const [level, title] of [["probable", say.probable], ["to-check", say.toCheck]]) {
    const list = causes.filter((c) => c.level === level);
    out.push("", `${title}${say.colon} ${list.length}`);
    for (const c of list) {
      out.push(`  ${c.route}${c.file ? `  (${c.file})` : ""}`);
      for (const f of c.findings) out.push(`    - ${say[f.kind]}${f.field && ` ${f.field}`}${say.colon} ${f.reasons.join(say.sep)}${f.where ? `  [${place(f.where)}]` : ""}`);
    }
  }
  if (changes) {
    const unread = changes.filter((c) => !c.breaking);
    out.push("", `${say.changes}${say.colon} ${changes.length - unread.length}`);
    for (const c of all ? changes : changes.filter((x) => x.breaking)) out.push(`  ${c.breaking ? `${say.readTag} ` : ""}${c.route} ${c.field}${say.colon} ${say[c.kind]} (${c.detail})`);
    if (!all && unread.length) out.push(`  (${say.otherChanges(unread.length)}${say.colon} ${say.showAll})`);
  }
  return out.join("\n");
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function toHtml({ causes, changes: every, routes }, { lang = "en" } = {}) {
  const say = messages(lang);
  const changes = every?.filter((c) => c.breaking);
  const hidden = every ? every.length - changes.length : 0;
  const section = (level, title) => {
    const list = causes.filter((c) => c.level === level);
    return `<h2>${title} <span>${list.length}</span></h2>${list.length ? list.map((c) => `<article><h3>${esc(c.route)}</h3><ul>${c.findings.map((f) =>
      `<li><b>${esc(say[f.kind])}</b> <code>${esc(f.field)}</code><br>${esc(f.reasons.join(say.sep))}${f.where ? `<br><small>${esc(place(f.where))}</small>` : ""}</li>`).join("")}</ul></article>`).join("") : `<p>${say.none}</p>`}`;
  };
  const diff = changes ? `<h2>${say.changes} <span>${changes.length}</span></h2>${changes.length ? `<ul>${changes.map((c) =>
    `<li><b>${esc(say[c.kind])}</b> <code>${esc(c.route)} ${esc(c.field)}</code><br>${esc(c.detail)}</li>`).join("")}</ul>` : `<p>${say.none}</p>`}${hidden ? `<p>${say.otherChanges(hidden)}.</p>` : ""}` : "";
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>APIContract</title><style>
:root{color-scheme:light dark;font:16px/1.5 system-ui,sans-serif}body{max-width:52rem;margin:0 auto;padding:2rem 1rem}h1{font-size:1.5rem}h2{font-size:1.15rem;margin-top:2rem}h2 span{font-weight:400;opacity:.7}h3{font:600 .95rem ui-monospace,monospace;margin:0;overflow-wrap:anywhere}article{border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:8px;padding:1rem;margin:.75rem 0}ul{padding-left:1.2rem;margin:.5rem 0 0}li{margin:.5rem 0}code{overflow-wrap:anywhere}small{opacity:.75}
</style></head><body><h1>${say.title}</h1><p>${say.observed(routes.length)}. ${say.reload}</p>${section("probable", say.probable)}${section("to-check", say.toCheck)}${diff}<details><summary>${say.routes}</summary><ul>${routes.map((r) => `<li><code>${esc(r)}</code></li>`).join("")}</ul></details></body></html>`;
}
