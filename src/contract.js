import { messages } from "./messages.js";
import { parentPath } from "./observe.js";

/** Contrat : pour chaque route, les champs reçus, leurs types, s'ils sont toujours là et si le front les lit. */
export function makeContract(session) {
  const routes = {};
  for (const [route, { shape, read }] of Object.entries(session.routes).sort(([a], [b]) => a.localeCompare(b))) {
    const fields = Object.create(null); // un champ peut s'appeler constructor
    for (const path of Object.keys(shape).sort()) {
      const parent = path ? shape[parentPath(path)] : null;
      const objects = parent?.objects ?? shape[path].n; // parent parfois null : seuls les objets comptent
      fields[path] = { types: [...shape[path].types].sort(), always: path.endsWith("[]") || shape[path].n >= objects, read: read.includes(path) };
    }
    routes[route] = fields;
  }
  return { version: 1, routes };
}

/** Complète un contrat avec un autre : un champ absent d'un côté devient facultatif. */
export function mergeContracts(old, now) {
  const routes = { ...old.routes };
  for (const [route, fields] of Object.entries(now.routes)) {
    const before = routes[route];
    if (!before) { routes[route] = fields; continue; }
    const merged = Object.create(null);
    for (const path of [...new Set([...Object.keys(before), ...Object.keys(fields)])].sort()) {
      const [a, b] = [before, fields].map((x) => (Object.hasOwn(x, path) ? x[path] : undefined));
      if (a && b) { merged[path] = { types: [...new Set([...a.types, ...b.types])].sort(), always: a.always && b.always, read: a.read || b.read }; continue; }
      // Absent d'un côté : facultatif seulement si son parent était bien là.
      const parent = (a ? fields : before)[parentPath(path)];
      merged[path] = { ...(a ?? b), always: (a ?? b).always && !parent?.types.includes("object") };
    }
    routes[route] = merged;
  }
  return { version: 1, routes };
}

/** Compare une session au contrat. breaking : le front lit ce champ. Une route non visitée n'est pas jugée. */
export function checkContract(contract, session, { lang } = {}) {
  const say = messages(lang);
  const now = makeContract(session).routes;
  const changes = [];
  for (const [route, fields] of Object.entries(contract.routes)) {
    if (!now[route]) continue;
    for (const [path, before] of Object.entries(fields)) {
      const after = now[route][path];
      const add = (kind, detail) => changes.push({ kind, route, field: path || say.response, breaking: before.read || !path, detail });
      if (!after) {
        // Parent absent, null ou liste vide : on ne peut rien conclure.
        const parent = now[route][parentPath(path)];
        if (before.always && !path.endsWith("[]") && parent?.types.includes("object")) add("field-removed", say.was(before.types.join(" | ")));
        continue;
      }
      const known = before.types.filter((t) => t !== "null");
      const added = after.types.filter((t) => !before.types.includes(t));
      const changed = added.filter((t) => t !== "null");
      if (known.length && changed.length) add("type-changed", `${known.join(" | ")} → ${changed.join(" | ")}`);
      else if (known.length && after.types.length === 1 && after.types[0] === "null" && before.types.includes("null")) changes.push({ kind: "always-null", route, field: path, breaking: false, detail: say.nullOnly(known.join(" | ")) });
      else if (added.includes("null")) add("now-nullable", say.maybeNull(known.join(" | ")));
    }
  }
  return changes.sort((a, b) => Number(b.breaking) - Number(a.breaking));
}
