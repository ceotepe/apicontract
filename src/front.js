import { followCopy, isId, isPlain, mergeShapes, observe, rawOf, shapeOf, toPlain } from "./observe.js";
import { activate } from "./runtime.js";
import { analyze, mergeSessions, similar } from "./analyze.js";

function routeOf(method, url) {
  const path = (url ?? "").replace(/^https?:\/\/[^/]+/, "").split(/[?#]/)[0];
  return `${(method ?? "get").toUpperCase()} ${path.split("/").map((s) => (isId(s) ? ":id" : s)).join("/")}`;
}

const SELF = import.meta.url.replace(/[^/]*$/, ""); // dossier de l'outil, tel qu'il apparaît dans les piles d'appels

const isLib = (line) => /node_modules|\/\.vite|\/deps\/|node:internal/.test(line);
const isNoise = (line) => /__apc|<anonymous>\)?$/.test(line) || !/:\d+:\d+/.test(line);

/** Lecture faite par une dépendance ? Ne regarde que le haut de la pile : appelé très souvent. */
function readByLibrary(trap) {
  if (!Error.captureStackTrace) return caller().library;
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 5;
  const holder = {};
  Error.captureStackTrace(holder, trap);
  Error.stackTraceLimit = limit;
  const line = holder.stack.split("\n").slice(1).find((l) => !isNoise(l));
  return Boolean(line && isLib(line));
}

/** Premier appelant hors de l'outil : { where, library }. library = lecture faite par une dépendance. */
function caller() {
  const frames = (new Error().stack ?? "").split("\n").slice(1)
    .filter((l) => !l.includes(SELF) && !isNoise(l));
  const clean = (l) => l?.trim().replace(/^at /, "").replace(/(https?|file):\/\/[^/]*/, "").replace(/\?[^:)]*/g, "");
  return { where: clean(frames.find((l) => !isLib(l)) ?? frames[0]), library: frames.length > 0 && isLib(frames[0]) };
}

// « En cours », EN_COURS et en-cours : la même valeur écrite autrement.
const normalize = (v) => String(v).normalize("NFD").replace(/[\u0300-\u036f\s_-]/g, "").toLowerCase();
const oneCase = (v) => v === v.toLowerCase() || v === v.toUpperCase();

/** Remplace une méthode ; renvoie de quoi la rétablir. */
function patch(owner, name, make) {
  const original = owner?.[name];
  if (typeof original !== "function") return () => {};
  owner[name] = make(original);
  return () => { owner[name] = original; };
}

/** Même chose pour une propriété calculée ; make reçoit la valeur d'origine et l'objet. */
function patchGetter(owner, name, make) {
  const original = owner && Object.getOwnPropertyDescriptor(owner, name);
  if (!original?.get || !original.configurable) return () => {};
  Object.defineProperty(owner, name, { ...original, get() { return make(original.get.call(this), this); } });
  return () => Object.defineProperty(owner, name, original);
}

// structuredClone, IndexedDB, les Web Workers et l'historique refusent un Proxy : on retente avec une copie simple.
const retryPlain = (original) => function patched(value, ...rest) {
  try { return original.call(this, value, ...rest); } catch (e) {
    if (e?.name !== "DataCloneError") throw e;
    return original.call(this, toPlain(value), ...rest);
  }
};

/**
 * Observe les réponses reçues par le front. Développement ou test uniquement.
 * watch().axios(instance) branche une instance ; les instances des modules instrumentés le sont automatiquement.
 */
export function watch({ fetch: withFetch = false } = {}) {
  const routes = {}; // route → { shape, read }
  const missing = {};
  const crashes = {};
  const values = {}; // comparaisons entre un champ et une constante du code
  const added = new Set(); // "route|champ" mis par le code sur une copie
  const unmatched = new Set();
  const undo = [];
  const instances = new WeakSet();
  const reads = new Map(); // "route|champ" → recherches d'appelant dans la fenêtre en cours, ou « done »
  let windowEnd = 0;
  let recent = []; // dernières lectures, pour relier une exception ou un NaN à un champ
  let lastMissing = null;
  const sent = new Map(); // champ absent → destinataires à qui il a été transmis ; null : aussi lu directement

  /**
   * Le destinataire prévoit-il l'absence de ce champ ? Seulement si son paramètre porte le même nom :
   * un formateur qui accepte n'importe quelle valeur vide ne dit rien de ce champ-là.
   */
  const planned = ({ fn, at, key }, leaf, depth = 0) => {
    if (depth > 8 || at === "ret") return false;
    const named = (name) => name === leaf || similar(name, leaf);
    if (key && fn?.defaultProps?.[key] !== undefined) return named(key);
    const spec = runtime.specOf(fn)?.[at];
    if (!spec) return false;
    const [head, inner] = key?.includes(".") ? key.split(".") : [null, key]; // « fallback.tags » : champ d'un objet reçu
    const known = head === null ? spec : spec.m?.[head] ?? (spec.k && !Object.hasOwn(spec.k, head) ? { r: spec.r } : {});
    const state = key === null ? spec.s : known.k && Object.hasOwn(known.k, inner) ? known.k[inner] : known.r;
    if (Array.isArray(state)) {
      return state.every(([target, next, name]) => {
        try { return planned({ fn: target(), at: next, key: name === "*" ? key : name }, leaf, depth + 1); } catch { return false; }
      });
    }
    return state === 1 && named(inner ?? spec.n ?? "");
  };
  const isPlanned = (id, leaf) => { const list = sent.get(id); return Boolean(list?.length) && list.every((t) => planned(t, leaf)); };

  /** Comme caller(), mais une colonne déclarée par le code compte comme une lecture du code. */
  const readBy = (name) => {
    const from = caller();
    const column = from.library && runtime.columnOf(name);
    return column ? { where: column, library: false } : from;
  };

  const wrap = (data, route, status) => {
    if (typeof data === "string" && status === 404 && /Cannot (GET|POST|PUT|PATCH|DELETE) \//.test(data)) unmatched.add(route);
    if (!isPlain(data) || rawOf(data) !== data) return data; // déjà observé
    const known = (routes[route] ??= { shape: Object.create(null), read: [] });
    mergeShapes(known.shape, shapeOf(data));
    return observe(data, {
      id: route,
      onAdd: (field) => added.add(`${route}|${field}`),
      onMissing: (field, parent, name, copy) => {
        const key = `${route}|${field}`;
        const guarded = runtime.isGuarded(name);
        const old = missing[key];
        lastMissing = key;
        if (!guarded && sent.get(key) !== null) {
          const to = runtime.receiverOf(name);
          const list = sent.get(key) ?? [];
          if (to) { if (!list.some((t) => t.at !== "ret" && t.fn === to.fn && t.at === to.at && t.key === to.key)) list.push(to); sent.set(key, list.length > 500 ? null : list); }
          else if (!caller().library) sent.set(key, null);
        }
        if (old && !copy && !guarded) old.copy = false;
        if (old && !old.library && (!old.guarded || guarded)) return; // rien de plus parlant à noter
        const from = readBy(name);
        if (old && from.library && !old.library) return;
        missing[key] = { route, status, field, guarded, copy: copy && old?.copy !== false, crashed: old?.crashed ?? false, available: Array.isArray(parent) ? null : Object.keys(parent).length, at: Date.now(), ...from };
      },
      onCoerce: (field) => {
        if (!caller().library) crash("object-coerced", { route, field }, "coerced");
      },
      onRead: (field, value, trap) => {
        recent.push({ route, field, value });
        if (recent.length > 60) recent = recent.slice(-40);
        const key = `${route}|${field}`;
        const tries = reads.get(key) ?? 0;
        if (tries === "done") return;
        // Un cache (SWR, React Query) relit tous les champs d'une réponse : on borne le travail par fenêtre
        // de temps, sans jamais renoncer à voir plus tard une lecture faite par le code.
        const now = Date.now();
        if (now > windowEnd) { windowEnd = now + 250; for (const [k, v] of reads) if (v !== "done") reads.delete(k); }
        if (tries > 300) return;
        const library = readByLibrary(trap) && !runtime.columnOf(field.split(".").pop());
        reads.set(key, library ? tries + 1 : "done");
        if (!library) known.read.push(field);
      },
    });
  };

  /** value (reçue) est-elle une constante attendue, ou la même écrite autrement ? */
  const compare = (value, expected, loose) => {
    if (typeof value !== "string" && typeof value !== "number") return;
    const exact = expected.find((e) => (loose ? String(e) === String(value) : e === value));
    const text = normalize(value);
    const literal = exact ?? (text && expected.find((e) => normalize(e) === text));
    if (literal === undefined || literal === "") return;
    const hit = recent.findLast((r) => r.value === value);
    if (!hit) return;
    const key = `${hit.route}|${hit.field}|${text}`;
    if (exact !== undefined) values[key] ??= { route: hit.route, field: hit.field, matched: true };
    if (exact !== undefined) values[key].matched = true;
    else {
      // Texte libre (« Riz » / « RIZ ») : peut-être voulu. Code (PAID / paid) ou type différent : sans doute une erreur.
      const code = typeof value !== typeof literal || (oneCase(value) && oneCase(literal));
      values[key] ??= { route: hit.route, field: hit.field, matched: false, code, expected: literal, type: typeof value, at: Date.now(), ...caller() };
    }
  };
  const onLookup = (dictionary, key) => {
    if (dictionary === rawOf(dictionary) && isPlain(dictionary) && !Array.isArray(dictionary)) compare(key, key in dictionary ? [key] : Object.keys(dictionary).slice(0, 300), false);
  };

  const crash = (kind, hit, message, ...args) => {
    crashes[`${hit.route}|${hit.field}|${kind}`] ??= { kind, route: hit.route, field: hit.field, guarded: runtime.isGuarded(hit.field.split(".").pop()), message, args, at: Date.now(), ...caller() };
  };

  /** Relie une exception au champ qui l'a causée (messages de V8 : Chrome, Edge, Node). */
  const captureError = (error) => {
    if (!(error instanceof Error)) return;
    const { message } = error;
    if (/Cannot (read|set) properties of null/.test(message)) {
      const hit = recent.findLast((r) => r.value === null);
      if (hit) crash("null-value", hit, "isNull");
    } else if (/Cannot read properties of undefined/.test(message)) {
      if (missing[lastMissing]) missing[lastMissing].crashed = true;
    } else if (/Objects are not valid as a React child/.test(message)) {
      const hit = recent.findLast((r) => isPlain(r.value) && !Array.isArray(r.value));
      if (hit) crash("object-coerced", hit, "child");
    } else {
      const call = message.match(/(\w+)\.(\w+) is not a function/);
      const hit = call && recent.findLast((r) => r.field.split(".").pop() === call[1] && r.value != null && typeof r.value[call[2]] !== "function");
      if (hit) crash("wrong-type", hit, "badCall", typeof hit.value, call[2]);
    }
  };

  const onNaN = (operands) => {
    for (const v of operands) {
      if (typeof v !== "string" || !Number.isNaN(Number(v))) continue;
      const hit = recent.findLast((r) => r.value === v);
      if (hit) crash("invalid-calculation", hit, "notNumeric");
    }
  };

  const watchAxios = (instance) => {
    if (!instance?.interceptors || instances.has(instance)) return;
    instances.add(instance);
    const id = instance.interceptors.response.use(
      (res) => { res.data = wrap(res.data, routeOf(res.config?.method, res.config?.url), res.status); return res; },
      (err) => { if (err?.response) err.response.data = wrap(err.response.data, routeOf(err.config?.method, err.config?.url), err.response.status); return Promise.reject(err); },
    );
    undo.push(() => { instance.interceptors.response.eject(id); instances.delete(instance); });
  };

  const runtime = activate({ onError: captureError, onNaN, onAxios: watchAxios, onCompare: compare, onLookup, onCopy: followCopy });
  undo.push(runtime.deactivate);
  undo.push(patch(globalThis, "structuredClone", retryPlain));
  for (const type of ["BroadcastChannel", "MessagePort", "Worker"]) undo.push(patch(globalThis[type]?.prototype, "postMessage", retryPlain));
  for (const name of ["put", "add"]) undo.push(patch(globalThis.IDBObjectStore?.prototype, name, retryPlain));
  for (const name of ["pushState", "replaceState"]) undo.push(patch(globalThis.History?.prototype, name, retryPlain));

  if (withFetch) {
    const methods = new WeakMap();
    undo.push(patch(globalThis, "fetch", (original) => async function patched(input, init) {
      const res = await original.call(this, input, init);
      methods.set(res, init?.method ?? input?.method ?? "GET");
      return res;
    }));
    undo.push(patch(globalThis.Response?.prototype, "json", (original) => async function patched() {
      const data = await original.call(this);
      return methods.has(this) ? wrap(data, routeOf(methods.get(this), this.url), this.status) : data;
    }));
    undo.push(patch(globalThis.Response?.prototype, "clone", (original) => function patched() {
      const copy = original.call(this);
      if (methods.has(this)) methods.set(copy, methods.get(this));
      return copy;
    }));
    // JSON.parse(await res.text()) : le texte reçu est retenu jusqu'à sa lecture par JSON.parse.
    const texts = new Map();
    const keep = (text, from) => {
      if (!/^\s*[[{]/.test(text)) return;
      texts.set(text, from);
      if (texts.size > 20) texts.delete(texts.keys().next().value);
    };
    undo.push(patch(globalThis.Response?.prototype, "text", (original) => async function patched() {
      const text = await original.call(this);
      if (!methods.has(this)) return text;
      const route = routeOf(methods.get(this), this.url);
      wrap(text, route, this.status);
      keep(text, { route, status: this.status });
      return text;
    }));
    undo.push(patch(JSON, "parse", (original) => function parse(text, reviver) {
      const data = original.call(this, text, reviver);
      const from = texts.size && typeof text === "string" ? texts.get(text) : null;
      if (!from) return data;
      texts.delete(text);
      return wrap(data, from.route, from.status);
    }));
    // XMLHttpRequest direct, superagent, jQuery… axios est déjà suivi par ses intercepteurs.
    const calls = new WeakMap(); // requête → { route, body }
    const xhr = globalThis.XMLHttpRequest?.prototype;
    undo.push(patch(xhr, "open", (original) => function open(method, url, ...rest) {
      if (/dispatchXhrRequest|xhrAdapter/.test(new Error().stack)) calls.delete(this); else calls.set(this, { route: routeOf(method, String(url)) });
      return original.call(this, method, url, ...rest);
    }));
    undo.push(patchGetter(xhr, "responseText", (text, request) => {
      const call = calls.get(request);
      if (call && request.readyState === 4) { wrap(text, call.route, request.status); keep(text, { route: call.route, status: request.status }); }
      return text;
    }));
    undo.push(patchGetter(xhr, "response", (body, request) => {
      const call = calls.get(request);
      if (!call || request.readyState !== 4) return body;
      if (typeof body === "string") { keep(body, { route: call.route, status: request.status }); return body; }
      if (request.responseType !== "json") return body;
      return (call.body ??= { value: wrap(body, call.route, request.status) }).value;
    }));
  }

  const onError = (e) => captureError(e.error ?? e.reason);
  if (typeof window !== "undefined") {
    for (const type of ["error", "unhandledrejection"]) {
      window.addEventListener(type, onError);
      undo.push(() => window.removeEventListener(type, onError));
    }
  }

  // Champ que le code ajoute lui-même à ses copies ({ ...user, selected: true }) : son absence sur une autre copie est normale.
  const settled = () => Object.fromEntries(Object.entries(missing).filter(([key, m]) => !(m.copy && added.has(key))).map(([key, { copy, ...m }]) =>
    [key, !m.guarded && isPlanned(key, m.field.split(".").pop()) ? { ...m, guarded: true, elsewhere: true } : m]));
  const snapshot = () => ({ routes, missing: settled(), crashes, values, unmatched: [...unmatched], requests: {} });
  return {
    axios: watchAxios,
    captureError,
    /** Données brutes de la session : routes, noms et types de champs. Des valeurs, seules les constantes déjà écrites dans le code du front. */
    snapshot,
    report: (options) => analyze(mergeSessions([snapshot()]), options),
    uninstall: () => undo.splice(0).reverse().forEach((u) => u()),
  };
}
