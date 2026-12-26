/**
 * Observe les lectures faites sur un objet JSON sans le modifier.
 * onRead(path, value, trap) : champ présent lu, trap = fonction au-dessus de laquelle se trouve l'appelant ; onMissing(path, parent, key) : champ absent lu ;
 * onCoerce(path) : objet utilisé comme un texte ou un nombre (« [object Object] », NaN) ;
 * onKeys(path, target) : parcours de toutes les clés (copie, JSON.stringify, Object.keys).
 */
// Clés que des bibliothèques sondent sur n'importe quel objet (await, JSON, React, tests...).
const PROBES = new Set(["then", "toJSON", "$$typeof", "nodeType", "tagName", "asymmetricMatch", "_isMockFunction", "isReactComponent", "displayName"]);
// Clé de dictionnaire plutôt que nom de champ : nombre, cuid, ObjectId, uuid, date.
const ID = /^(\d+|c[a-z0-9]{24}|[0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f-]{27}|\d{4}-\d{2}(-\d{2}.*)?)$/i;

export const isId = (key) => ID.test(key);
export const isPlain = (v) => Array.isArray(v) || (v !== null && typeof v === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(v)));
export const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
export const childPath = (parent, path, key) => {
  if (Array.isArray(parent)) return `${path}[]`;
  const name = isId(key) ? "{}" : key;
  return path ? `${path}.${name}` : name;
};
export const parentPath = (path) => (path.endsWith("[]") ? path.slice(0, -2) : path.includes(".") ? path.slice(0, path.lastIndexOf(".")) : "");

const observed = new WeakMap(); // proxy → objet d'origine
const origins = new WeakMap(); // proxy → { path, handlers, copy } : de quoi suivre une copie faite par le code
export const rawOf = (v) => (v !== null && typeof v === "object" ? observed.get(v) ?? v : v);

/** Format d'un texte sensible, reconnu à sa forme : mot de passe haché ou jeton signé. */
export function secretFormat(v) {
  if (typeof v !== "string" || v.length < 30) return null;
  if (/^\$(2[abxy]\$\d\d|argon2(id|i|d)|scrypt|pbkdf2[\w-]*)\$/.test(v)) return "hash";
  return /^eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+$/.test(v) ? "jwt" : null;
}

/** Copie sans proxy, pour les API qui refusent de cloner un objet observé. */
export function toPlain(v, seen = new Map()) {
  if (!isPlain(v)) return v;
  if (seen.has(v)) return seen.get(v);
  const out = Array.isArray(v) ? [] : {};
  seen.set(v, out);
  for (const k of Object.keys(v)) out[k] = toPlain(v[k], seen);
  return out;
}

/**
 * value vient d'être copiée depuis sources ({ ...a, x }, Object.assign, reste d'une déstructuration) : la copie est
 * observée à son tour, au même endroit de la même réponse. Les clés mises par le code ne sont pas des champs de l'API.
 * Deux réponses mélangées : on ne saurait pas à laquelle attribuer un champ absent, la copie n'est pas suivie.
 */
export function followCopy(value, sources, removed = []) {
  const known = sources.map((s) => (s !== null && typeof s === "object" ? origins.get(s) : null)).filter(Boolean);
  const [first] = known;
  if (!first || !isPlain(value) || Array.isArray(value) || observed.has(value)) return value;
  if (known.some((o) => o.path !== first.path || o.handlers.id !== first.handlers.id)) return value;
  const raws = sources.filter((s) => s !== null && typeof s === "object" && origins.has(s));
  const fromApi = (key) => raws.some((s) => !origins.get(s).local?.has(key) && Object.hasOwn(rawOf(s), key) && rawOf(rawOf(s)[key]) === rawOf(value[key]));
  const local = new Set(Object.keys(value).filter((key) => !fromApi(key)));
  for (const key of [...local, ...removed]) first.handlers.onAdd?.(first.path ? `${first.path}.${key}` : key);
  return first.copy(value, local);
}

export function observe(root, handlers) {
  const proxies = new WeakMap(); // même objet → même proxy, pour garder les comparaisons ===

  /** local : clés d'une copie mises par le code, à laisser tranquilles. */
  const wrap = (target, path, local = null) => {
    if (!isPlain(target) || observed.has(target)) return target;
    if (proxies.has(target)) return proxies.get(target);
    const get = (t, key, receiver) => {
        const value = Reflect.get(t, key, receiver);
        if (key === Symbol.toPrimitive && !Array.isArray(t)) handlers.onCoerce?.(path);
        if (typeof key === "symbol") return value;
        const isIndex = Array.isArray(t) && /^\d+$/.test(key);
        if (!(key in t)) {
          // Index hors limites ou identifiant absent d'un dictionnaire : pas un écart de contrat.
          if (!isId(key) && !PROBES.has(key) && !key.startsWith("@@")) handlers.onMissing?.(path ? `${path}.${key}` : key, t, key, local !== null);
          return value;
        }
        if (!Object.hasOwn(t, key) || (Array.isArray(t) && !isIndex)) return value; // méthodes, length
        if (local?.has(key)) return value;
        const p = childPath(t, path, key);
        handlers.onRead?.(p, rawOf(value), get);
        const d = Object.getOwnPropertyDescriptor(t, key);
        if (!d.configurable && !d.writable) return value; // objet gelé : un proxy est interdit ici
        return wrap(value, p);
    };
    const proxy = new Proxy(target, {
      get,
      // Object.freeze (MUI DataGrid gèle ses lignes) : ensuite, un proxy n'a plus le droit de remplacer
      // les valeurs. On enveloppe donc les enfants juste avant.
      preventExtensions(t) {
        for (const key of Object.keys(t)) {
          const d = Object.getOwnPropertyDescriptor(t, key);
          if (d.writable && !local?.has(key)) t[key] = wrap(t[key], childPath(t, path, key));
        }
        return Reflect.preventExtensions(t);
      },
      defineProperty(t, key, descriptor) {
        if (local && typeof key === "string") {
          if (!Object.hasOwn(t, key)) handlers.onAdd?.(path ? `${path}.${key}` : key);
          local.add(key);
        }
        return Reflect.defineProperty(t, key, descriptor);
      },
      ownKeys(t) {
        handlers.onKeys?.(path, t);
        return Reflect.ownKeys(t);
      },
    });
    proxies.set(target, proxy);
    observed.set(proxy, target);
    origins.set(proxy, { path, handlers, local, copy: (value, keys) => wrap(value, path, keys) });
    return proxy;
  };

  return wrap(root, "");
}

/** Forme d'une valeur JSON, sans aucune valeur : { "items[].name": { n, types: ["string"], secret? } } */
export function shapeOf(value, path = "", out = Object.create(null)) {
  const entry = (out[path] ??= { n: 0, types: [] });
  entry.n++;
  const type = typeOf(value);
  if (type === "object") entry.objects = (entry.objects ?? 0) + 1;
  if (!entry.types.includes(type)) entry.types.push(type);
  const secret = secretFormat(value);
  if (secret) entry.secret = secret;
  if (Array.isArray(value)) value.forEach((v) => shapeOf(v, `${path}[]`, out));
  else if (isPlain(value)) for (const k of Object.keys(value)) shapeOf(value[k], childPath(value, path, k), out);
  return out;
}

export function mergeShapes(into, from) {
  for (const [path, { n, types, secret, objects }] of Object.entries(from)) {
    const entry = (into[path] ??= { n: 0, types: [] });
    entry.n += n;
    if (objects) entry.objects = (entry.objects ?? 0) + objects;
    if (secret) entry.secret = secret;
    for (const t of types) if (!entry.types.includes(t)) entry.types.push(t);
  }
  return into;
}
