import { analyze, mergeSessions } from "./analyze.js";
import { isId, isPlain, observe, rawOf } from "./observe.js";

const copies = new WeakMap(); // corps observé → suivi de ses copies

/** Champ de formulaire laissé vide : ne pas le lire ne perd rien. */
const isEmpty = (v) => v === undefined || v === null || ["", "null", "undefined"].includes(v) || (typeof v === "object" && !Object.keys(v).length);

/** Appelé par le code transformé (server.js) : la copie d'un corps observé est observée à son tour. */
export const trackCopy = (sources, copy) => {
  const source = sources.find((s) => s && typeof s === "object" && copies.has(s));
  return source ? copies.get(source)(copy) : copy;
};

/**
 * Middleware Express, à placer après express.json() et avant les routes. Développement ou test uniquement.
 * reportTo : adresse du serveur « watch », pour réunir les deux rapports.
 * group : nom de l'en-tête qui sépare les requêtes par essai (mesures seulement).
 * Signale les routes inexistantes, et les champs envoyés mais jamais lus, surtout quand l'API en cherche un autre.
 */
export function watchExpress({ reportTo, group } = {}) {
  const unmatched = new Set();
  const parts = new Map(); // « route|body » → champs envoyés, lus et cherchés, toutes requêtes réunies

  const id = `api-${process.pid}-${Date.now()}`;
  let timer = null;
  const schedule = () => {
    if (!reportTo || timer) return;
    timer = setTimeout(() => {
      timer = null;
      const body = JSON.stringify({ id, session: snapshot() });
      // Sans IPv6 (conteneur), Vite peut n'écouter que sur ::1 alors que « localhost » mène ici à 127.0.0.1.
      const send = ([to, ...others]) => fetch(to, { method: "POST", body }).catch(() => (others.length ? send(others) : null)); // serveur « watch » arrêté
      send([reportTo, ...(new URL(reportTo).hostname === "localhost" ? ["[::1]", "127.0.0.1"].map((h) => reportTo.replace("//localhost", `//${h}`)) : [])]);
    }, 1000);
    timer.unref();
  };

  /** Observe req.body ou req.query, même remplacé plus tard par multer pour les formulaires avec fichiers. */
  const plug = (req, part, watched) => {
    let value = req[part];
    let shown;
    let filling = false; // multer remplit l'objet pendant la réception : ses propres lectures ne comptent pas
    const wrap = () => {
      if (!isPlain(value) || Array.isArray(value) || rawOf(value) !== value) return value;
      const seen = (watched[part] ??= { sent: new Set(), read: new Set(), missing: new Set() });
      if (!seen.sent.size) Object.keys(value).filter((k) => !isEmpty(value[k])).forEach((k) => seen.sent.add(k));
      let before = seen.read;
      const handlers = {
        onRead: (field) => seen.read.add(field.split(/[.[]/)[0]),
        onMissing: (field) => { if (!field.includes(".")) seen.missing.add(field); },
        onKeys: (path) => {
          if (path) return;
          before = new Set(seen.read);
          seen.sent.forEach((k) => seen.read.add(k));
        },
      };
      const proxy = observe(value, handlers);
      const follow = (copy) => {
        seen.read = new Set(before);
        const next = observe(copy, handlers);
        copies.set(next, follow);
        return next;
      };
      copies.set(proxy, follow);
      return proxy;
    };
    Object.defineProperty(req, part, {
      configurable: true,
      enumerable: true,
      get: () => (filling && !req.readableEnded ? value : (shown ??= wrap())),
      set: (v) => { value = v; shown = undefined; filling = !req.readableEnded; },
    });
  };

  const middleware = (req, res, next) => {
    const watched = {};
    for (const part of ["body", "query"]) plug(req, part, watched);

    res.on("finish", () => {
      schedule();
      const path = req.originalUrl.split("?")[0].split("/").map((s) => (isId(s) ? ":id" : s)).join("/");
      if (!req.route) {
        if (res.statusCode === 404 && !/^\/(favicon\.ico|robots\.txt)?$/.test(path)) unmatched.add(`${req.method} ${path}`);
        return;
      }
      const trial = group && req.headers[group];
      const route = `${req.method} ${req.baseUrl}${req.route.path}${trial ? ` #${trial}` : ""}`;
      for (const [part, seen] of Object.entries(watched)) {
        const key = `${route}|${part}`;
        if (!parts.has(key)) parts.set(key, { route, part, sent: new Set(), read: new Set(), missing: new Set(), done: false });
        const all = parts.get(key);
        for (const list of ["sent", "read", "missing"]) seen[list].forEach((k) => all[list].add(k));
        all.done ||= res.statusCode < 400; // après un refus, la suite du code n'a pas lu les autres champs
      }
    });
    next();
  };

  const requests = () => Object.fromEntries([...parts].flatMap(([key, { route, part, sent, read, missing, done }]) => {
    const unread = [...sent].filter((k) => !read.has(k));
    return unread.length ? [[key, { route, part, unread, missing: [...missing].filter((k) => !sent.has(k)), done }]] : [];
  }));
  const snapshot = () => ({ routes: {}, missing: {}, crashes: {}, values: {}, unmatched: [...unmatched], requests: requests() });
  return { middleware, snapshot, report: (options) => analyze(mergeSessions([snapshot()]), options) };
}
