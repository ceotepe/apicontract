/**
 * Fonctions appelées par le code instrumenté (voir instrument.js). Sans observateur actif, elles ne font rien
 * de plus que l'opération d'origine. makeStub est copié tel quel dans chaque module : il doit rester autonome.
 */
export function makeStub() {
  const arith = (op, a, b) => (op === "*" ? a * b : op === "/" ? a / b : op === "%" ? a % b : a - b);
  return {
    pending: [],
    columns: {}, //             champ lu par un tableau → endroit où la colonne est déclarée
    f(columns) { Object.assign(this.columns, columns); },
    specs: new WeakMap(), //    fonction → ce qu'elle prévoit pour ses paramètres (voir flow.js)
    z(fn, spec) { if (typeof fn === "function" || (fn && typeof fn === "object")) this.specs.set(fn, spec); },
    v: () => 0, //              début de la lecture d'un champ transmis tel quel à une fonction
    x: (fn) => fn, //           fonction dont l'objet renvoyé va être étalé
    y: (_, value) => value, //  objet renvoyé, étalé dans les propriétés d'un destinataire
    arith,
    g: () => 0, //              début d'une lecture gardée (champs dont l'absence est prévue)
    u: (_, value) => value, //  fin de la lecture gardée
    s: (_, value) => value, //  déstructuration avec valeurs par défaut
    b: arith, //                opération arithmétique
    w: (value) => value, //     valeur comparée à des constantes du code
    o: (_, key) => key, //      clé cherchée dans un dictionnaire du code
    q: (_, value) => value, //  texte converti en nombre
    c() {}, //                  exception reçue par un catch
    k: (fn) => fn, //           fonction passée à .catch()
    l: () => 0, //              début d'une copie
    e: (source) => source, //   objet recopié
    m: (_, copy) => copy, //    fin de la copie
    r: (_, rest) => rest, //    reste d'une déstructuration
    a(axios) { this.pending.push(axios); return axios; }, // instance axios créée
  };
}

const oneLine = makeStub.toString().replace(/\/\/[^\n]*/g, "").replace(/\s*\n\s*/g, " ");
export const HEADER = `var __apc = (globalThis.__apc ??= (${oneLine})()); `;

export const runtime = () => (globalThis.__apc ??= makeStub());

/** Active les vraies fonctions ; renvoie de quoi les retirer. */
export function activate({ onError, onNaN, onAxios, onCompare, onLookup, onCopy }) {
  const apc = runtime();
  const idle = makeStub();
  const stack = []; // noms gardés, ou { to, name } : champ transmis
  const pending = new WeakMap(); // fonction → champs absents partis dans l'objet qu'elle renvoie
  const copies = []; // copies en cours, chacune avec les objets recopiés
  let scheduled = false;
  const push = (names, list = stack) => {
    const index = list.length;
    list.push(names);
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(() => { scheduled = false; stack.length = 0; copies.length = 0; }); // après une exception, rien ne reste gardé
    }
    return index;
  };
  // Objet renvoyé : sa destination n'est connue qu'après le retour. Sans elle, l'absence reste non prévue.
  const hold = (t) => {
    if (t.at !== "ret" || typeof t.fn !== "function") return;
    const list = pending.get(t.fn);
    if (list) list.push(t); else pending.set(t.fn, [t]);
  };
  Object.assign(apc, {
    g: (names) => push(names),
    l: () => push([], copies),
    e(source) { copies.at(-1)?.push(source); return source; },
    m(index, copy) { const sources = copies[index] ?? []; copies.length = index; return onCopy ? onCopy(copy, sources) : copy; },
    r(removed, rest) { const sources = copies.pop() ?? []; return onCopy ? onCopy(rest, sources, removed) : rest; },
    v: (fn, at, key, name) => push({ to: { fn, at, key }, name }),
    x(fn) { if (typeof fn === "function") pending.delete(fn); return fn; },
    y(fn, value, to, at) {
      const list = typeof fn === "function" ? pending.get(fn) : null;
      if (list) { pending.delete(fn); for (const t of list) { t.fn = to; t.at = at; hold(t); } }
      return value;
    },
    u(index, value) { stack.length = index; return value; },
    s(names, value) { push(names); return value; },
    b(op, a, b) {
      const r = idle.arith(op, a, b);
      if (typeof r === "number" && r !== r) onNaN?.([a, b]); // eslint-disable-line no-self-compare
      return r;
    },
    w(value, literals, loose) { onCompare?.(value, literals, loose); return value; },
    o(dictionary, key) { if (typeof key === "string") onLookup?.(dictionary, key); return key; },
    q(name, value) {
      if (typeof value === "string" && value.trim() && Number.isNaN(name === "Number" ? Number(value) : parseFloat(value))) onNaN?.([value]);
      return value;
    },
    c: (error) => onError?.(error),
    k: (fn) => (typeof fn === "function" ? function caught(error) { onError?.(error); return fn.call(this, error); } : fn),
    a(axios) { onAxios?.(axios); return axios; },
  });
  apc.pending.splice(0).forEach((x) => onAxios?.(x));
  return {
    columnOf: (key) => (apc.columns && Object.hasOwn(apc.columns, key) ? apc.columns[key] : undefined),
    isGuarded: (key) => stack.some((names) => Array.isArray(names) && (names.includes(key) || names.includes("*"))),
    /** Destinataire du champ en cours de lecture, s'il est transmis tel quel. */
    receiverOf(name) {
      const entry = stack.findLast((e) => !Array.isArray(e) && e.name === name);
      if (!entry) return null;
      const to = { ...entry.to };
      hold(to);
      return to;
    },
    specOf: (fn) => (fn && (typeof fn === "function" || typeof fn === "object") ? apc.specs?.get(fn) : undefined),
    deactivate: () => { const { pending: a, columns, specs, z, ...rest } = idle; Object.assign(apc, rest); },
  };
}
