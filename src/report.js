const KINDS = {
  "champ-absent": "Champ absent", "liste-attendue": "Liste attendue", "valeur-nulle": "Valeur nulle", "mauvais-type": "Mauvais type",
  "calcul-invalide": "Calcul invalide", "route-inexistante": "Route inexistante", "requete-differente": "Requête différente",
  "donnee-sensible": "Donnée sensible", "valeur-differente": "Valeur différente", "objet-converti": "Objet mal utilisé",
  "champ-disparu": "Champ disparu", "type-change": "Type changé", "devenu-nullable": "Peut maintenant être null", "toujours-null": "Toujours null",
};
const kind = (k) => KINDS[k] ?? k;
const place = (where) => where?.replace(/^.*\((.*)\)$/, "$1") ?? "";

export function toText({ causes, changes, routes }, { all = false } = {}) {
  const out = [`${routes.length} route(s) observée(s)`];
  for (const [level, title] of [["probable", "Problèmes probables"], ["a-verifier", "À vérifier"]]) {
    const list = causes.filter((c) => c.level === level);
    out.push("", `${title} : ${list.length}`);
    for (const c of list) {
      out.push(`  ${c.route}${c.file ? `  (${c.file})` : ""}`);
      for (const f of c.findings) out.push(`    - ${kind(f.kind)} ${f.field} : ${f.reasons.join(" ; ")}${f.where ? `  [${place(f.where)}]` : ""}`);
    }
  }
  if (changes) {
    const unread = changes.filter((c) => !c.breaking);
    out.push("", `Changements par rapport au contrat, sur des champs lus par le front : ${changes.length - unread.length}`);
    for (const c of all ? changes : changes.filter((x) => x.breaking)) out.push(`  ${c.breaking ? "[lu par le front] " : ""}${c.route} ${c.field} : ${kind(c.kind)} (${c.detail})`);
    if (!all && unread.length) out.push(`  (${unread.length} autre(s) sur des champs que le front ne lit pas : --all pour les voir)`);
  }
  return out.join("\n");
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function toHtml({ causes, changes: every, routes }) {
  const changes = every?.filter((c) => c.breaking);
  const hidden = every ? every.length - changes.length : 0;
  const section = (level, title, empty) => {
    const list = causes.filter((c) => c.level === level);
    return `<h2>${title} <span>${list.length}</span></h2>${list.length ? list.map((c) => `<article><h3>${esc(c.route)}</h3><ul>${c.findings.map((f) =>
      `<li><b>${esc(kind(f.kind))}</b> <code>${esc(f.field)}</code><br>${esc(f.reasons.join(" ; "))}${f.where ? `<br><small>${esc(place(f.where))}</small>` : ""}</li>`).join("")}</ul></article>`).join("") : `<p>${empty}</p>`}`;
  };
  const diff = changes ? `<h2>Changements sur des champs lus par le front <span>${changes.length}</span></h2>${changes.length ? `<ul>${changes.map((c) =>
    `<li><b>${esc(kind(c.kind))}</b> <code>${esc(c.route)} ${esc(c.field)}</code><br>${esc(c.detail)}${c.breaking ? " (lu par le front)" : ""}</li>`).join("")}</ul>` : "<p>Aucun.</p>"}${hidden ? `<p>${hidden} autre(s) sur des champs que le front ne lit pas.</p>` : ""}` : "";
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>APIContract</title><style>
:root{color-scheme:light dark;font:16px/1.5 system-ui,sans-serif}body{max-width:52rem;margin:0 auto;padding:2rem 1rem}h1{font-size:1.5rem}h2{font-size:1.15rem;margin-top:2rem}h2 span{font-weight:400;opacity:.7}h3{font:600 .95rem ui-monospace,monospace;margin:0;overflow-wrap:anywhere}article{border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:8px;padding:1rem;margin:.75rem 0}ul{padding-left:1.2rem;margin:.5rem 0 0}li{margin:.5rem 0}code{overflow-wrap:anywhere}small{opacity:.75}
</style></head><body><h1>Écarts entre l'API et le front</h1><p>${routes.length} route(s) observée(s). Recharge la page pour actualiser.</p>${section("probable", "Problèmes probables", "Aucun.")}${section("a-verifier", "À vérifier", "Rien.")}${diff}<details><summary>Routes observées</summary><ul>${routes.map((r) => `<li><code>${esc(r)}</code></li>`).join("")}</ul></details></body></html>`;
}
