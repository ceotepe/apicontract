import { messages } from "./messages.js";
import { mergeShapes, parentPath } from "./observe.js";

const LIST_METHODS = new Set(["map", "filter", "forEach", "reduce", "find", "some", "every", "slice", "sort", "flatMap"]);

const tokens = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[\s_-]+/).filter(Boolean)
  .map((t) => (t.length > 3 ? t.replace(/s$/, "") : t));

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Nom d'un champ secret : password, smtpPassword, passwordHash, clientSecret, privateKey. Pas passwordUpdatedAt. */
const isSecretName = (name) => /(password|passwd|pwd|mdp|secret|private ?key|secret ?key|password ?(hash|digest))$/.test(name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase());
const LOGIN = /auth|login|log-in|sign-?in|sign-?up|register|token|refresh|unlock/i;

/** Données sensibles reçues par le navigateur, qu'elles soient affichées ou non. */
function secrets(route, { shape, read }, say) {
  const found = [];
  for (const [field, { types, secret }] of Object.entries(shape)) {
    const name = leafOf(field).replace(/\[\]/g, "");
    if (!types.includes("string")) continue;
    const add = (level, reason) => found.push({ kind: "sensitive-data", level, route, field, reasons: [reason], group: "secret" });
    if (secret === "hash") add("probable", say.hash);
    else if (isSecretName(name)) add("probable", say.secret);
    else if (secret === "jwt") { if (!LOGIN.test(route) || field.includes("[]")) add("probable", say.jwt); }
    else if (/(^t|T|_t)oken$|^api_?key$/i.test(name) && !read.includes(field)) add("to-check", say.unreadToken);
  }
  return found;
}

/** Deux noms qui désignent sans doute la même chose : fullName / full_name, orders / order_list, qty / quantity. */
export function similar(a, b) {
  if (a.replace(/\D/g, "") !== b.replace(/\D/g, "")) return false; // phone et phone2 sont deux champs
  const [x, y] = [tokens(a), tokens(b)];
  const [p, q] = [x.join(""), y.join("")];
  if (p === q) return true;
  const [few, many] = x.length <= y.length ? [x, y] : [y, x];
  if (few.length < many.length && few.join("").length >= 4 && few.every((t) => many.includes(t))) return true;
  const [short, long] = p.length <= q.length ? [p, q] : [q, p];
  if (short.length >= 4 && distance(p, q) <= (short.length >= 8 ? 2 : 1)) return true;
  let i = 0; // abréviation : mêmes première et dernière lettres, lettres dans l'ordre
  for (const letter of long) if (letter === short[i]) i++;
  return short.length >= 3 && short.length <= long.length / 2 && i === short.length && short[0] === long[0] && short.at(-1) === long.at(-1);
}

/**
 * Plus strict, pour un champ dont l'absence est prévue : un mot ajouté devant (date / stockoutDate) ou plusieurs
 * derrière (type / typeOfPerson) désignent en général un autre champ. total / totalAmount reste rapproché.
 */
export function sameField(a, b, relation = true) {
  const [few, many] = [tokens(a), tokens(b)].sort((x, y) => x.length - y.length);
  if (relation && many.length === few.length + 1 && many.at(-1) === "id") return false; // service / serviceId : la fiche liée et sa clé
  if (few.length === many.length || !few.every((t) => many.includes(t))) return similar(a, b);
  return similar(a, b) && few.length * 2 >= many.length && few.every((t, i) => many[i] === t);
}

/** Réunit plusieurs sessions (rechargements de page) en une seule. */
export function mergeSessions(sessions) {
  const out = { routes: {}, missing: {}, crashes: {}, values: {}, unmatched: [], requests: {} };
  for (const s of sessions) {
    for (const [route, { shape, read }] of Object.entries(s.routes ?? {})) {
      const r = (out.routes[route] ??= { shape: Object.create(null), read: [] });
      mergeShapes(r.shape, shape);
      r.read = [...new Set([...r.read, ...read])];
    }
    for (const [key, m] of Object.entries(s.missing ?? {})) {
      const old = out.missing[key];
      // On garde la lecture la plus parlante : non gardée, puis venant du code de l'application.
      const better = !old || (old.library && !m.library) || (old.library === m.library && old.guarded && !m.guarded);
      out.missing[key] = { ...(better ? m : old), crashed: Boolean(old?.crashed || m.crashed) };
    }
    Object.assign(out.crashes, s.crashes);
    for (const [key, v] of Object.entries(s.values ?? {})) out.values[key] = { ...v, ...out.values[key], matched: Boolean(v.matched || out.values[key]?.matched) };
    out.unmatched = [...new Set([...out.unmatched, ...(s.unmatched ?? [])])];
    Object.assign(out.requests, s.requests);
  }
  return out;
}

const fileOf = (where) => where?.match(/([^\s()]+?):\d+(:\d+)?\)?$/)?.[1] ?? "";
const leafOf = (path) => path.split(".").pop();

/**
 * Transforme une session en causes classées. Deux niveaux :
 *   probable    donnée sensible, exception, valeur écrite autrement, calcul invalide, route inexistante, champ lu sans garde ou au nom presque identique ;
 *   to-check  champ absent dont l'absence est prévue par le code.
 */
export function analyze(session, { ignore = [], lang } = {}) {
  const say = messages(lang);
  const found = [];
  for (const m of Object.values(session.missing)) {
    const { shape = {}, read = [] } = session.routes[m.route] ?? {};
    if (m.library || shape[m.field]) continue; // sonde de bibliothèque, ou champ facultatif déjà reçu ailleurs
    const parent = parentPath(m.field);
    const name = leafOf(m.field);
    const siblings = Object.keys(shape).filter((p) => p && p !== parent && !p.endsWith("[]") && parentPath(p) === parent);
    const twin = siblings.find((p) => !read.includes(p) && (m.guarded ? sameField : similar)(leafOf(p), name));
    const list = LIST_METHODS.has(name) && m.available !== null;
    const reasons = [
      list && say.objectForList,
      m.crashed && say.throws,
      twin && say.twin(leafOf(twin)),
      !m.guarded && !list && say.unguarded,
    ].filter(Boolean);
    found.push({ kind: list ? "list-expected" : "missing-field", level: reasons.length ? "probable" : "to-check", route: m.route, field: m.field, where: m.where, reasons: reasons.length ? reasons : [m.elsewhere ? say.guardedElsewhere : say.guarded], available: siblings.map(leafOf) });
  }
  for (const c of Object.values(session.crashes)) found.push({ ...c, level: c.guarded ? "to-check" : "probable", reasons: [typeof say[c.message] === "function" ? say[c.message](...c.args) : say[c.message]] });
  for (const [route, r] of Object.entries(session.routes)) found.push(...secrets(route, r, say));
  for (const v of Object.values(session.values)) {
    if (v.matched || v.library) continue; // le code gère aussi l'écriture reçue
    found.push({ kind: "value-mismatch", level: v.code ? "probable" : "to-check", route: v.route, field: v.field, where: v.where, reasons: [typeof v.expected === v.type ? say.sameValue(v.expected) : say.otherType(JSON.stringify(v.expected), v.type)] });
  }
  for (const route of session.unmatched) found.push({ kind: "missing-route", level: "probable", route, field: "", reasons: [say.noRoute] });
  for (const r of Object.values(session.requests)) {
    const pairs = r.unread.flatMap((sent) => r.missing.filter((want) => sameField(sent, want, false)).map((want) => say.sentRead(sent, want)));
    if (!pairs.length && r.done === false && !r.missing.length) continue; // requête refusée : l'API s'est arrêtée avant de tout lire
    found.push({ kind: "request-mismatch", level: pairs.length ? "probable" : "to-check", route: r.route, field: `${r.part}: ${r.unread.join(", ")}`, reasons: pairs.length ? pairs : [say.unread(r.unread.join(", "), r.missing.join(", "))] });
  }

  // Une cause = même route et même fichier.
  const causes = new Map();
  for (const f of found) {
    if (ignore.some((i) => i === f.route || i === `${f.route} ${f.field}`)) continue;
    const key = `${f.route}|${f.kind === "request-mismatch" ? "requete" : f.group ? f.group : fileOf(f.where) || parentPath(f.field)}`;
    if (!causes.has(key)) causes.set(key, { level: "to-check", route: f.route, file: fileOf(f.where), findings: [] });
    const cause = causes.get(key);
    cause.findings.push(f);
    if (f.level === "probable") cause.level = "probable";
  }
  for (const c of causes.values()) c.findings.sort((a, b) => (a.level === b.level ? 0 : a.level === "probable" ? -1 : 1));
  const secret = (c) => Number(c.findings[0].kind === "sensitive-data" && c.level === "probable");
  return [...causes.values()].sort((a, b) => secret(b) - secret(a) || (a.level === b.level ? b.findings.length - a.findings.length : a.level === "probable" ? -1 : 1));
}
