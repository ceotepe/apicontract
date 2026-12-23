import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { SourceMap } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { analyze, mergeSessions } from "./analyze.js";
import { checkContract } from "./contract.js";
import { instrument } from "./instrument.js";
import { toHtml } from "./report.js";

const SRC = dirname(fileURLToPath(import.meta.url));
const CLIENT = "/@apicontract/client.js";

/** Plugin Vite, actif uniquement en serveur de développement (apply: "serve"). */
export function apicontract({ sessionFile, contractFile, ignore = [], lang, fresh = false, fetch = true }) {
  let root;
  const sessions = new Map();
  const load = (file) => (file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
  const previous = fresh ? null : load(sessionFile);
  if (previous) sessions.set("previous", previous);

  /** Session courante, sans les constats dont le fichier a été corrigé depuis. */
  const current = () => {
    const merged = mergeSessions([...sessions.values()]);
    const stale = (f) => {
      const file = f.where?.match(/([^\s()]+?):\d+(:\d+)?\)?$/)?.[1];
      const full = file && join(root, file);
      return full && existsSync(full) && statSync(full).mtimeMs > f.at;
    };
    for (const list of [merged.missing, merged.crashes, merged.values]) for (const [k, f] of Object.entries(list)) if (stale(f)) delete list[k];
    return merged;
  };
  const results = () => {
    const session = current();
    const contract = load(contractFile);
    return { causes: analyze(session, { ignore, lang }), changes: contract ? checkContract(contract, session, { lang }) : null, routes: Object.keys(session.routes).sort() };
  };

  /** Position dans le code servi → fichier et ligne d'origine. */
  const original = async (server, where) => {
    const m = where?.match(/^(.*?\(?)(\/[^\s()]+?):(\d+):(\d+)(\)?)$/);
    if (!m) return where;
    const map = (await server.moduleGraph.getModuleByUrl(m[2]))?.transformResult?.map;
    if (!map?.mappings) return where;
    const entry = new SourceMap(map).findEntry(Number(m[3]) - 1, Number(m[4]) - 1);
    return entry?.originalLine === undefined ? where : `${m[1]}${m[2]}:${entry.originalLine + 1}${m[5]}`;
  };

  const inject = {
    name: "apicontract:inject",
    apply: "serve",
    enforce: "pre",
    configResolved(config) { root = config.root; },
    resolveId: (id) => (id === CLIENT ? id : null),
    load: (id) => (id === CLIENT ? `
import { watch } from ${JSON.stringify(`/@fs${join(SRC, "front.js")}`)};
const w = (window.__apicontract = watch({ fetch: ${fetch} }));
const id = Math.random().toString(36).slice(2);
const post = XMLHttpRequest;
let last = "";
setInterval(() => {
  const body = JSON.stringify({ id, session: w.snapshot() });
  if (body === last) return;
  last = body;
  const x = new post();
  x.open("POST", "/__apicontract/data");
  x.send(body);
}, 1500);
` : null),
    transformIndexHtml: () => [{ tag: "script", attrs: { type: "module", src: CLIENT }, injectTo: "head-prepend" }],
    configureServer(server) {
      server.middlewares.use("/__apicontract", (req, res) => {
        if (req.method !== "POST") {
          const json = req.url.startsWith("/data");
          res.setHeader("Content-Type", json ? "application/json" : "text/html; charset=utf-8");
          res.end(json ? JSON.stringify(results()) : toHtml(results(), { lang }));
          return;
        }
        const chunks = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", async () => {
          try {
            const { id, session } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            for (const f of [...Object.values(session.missing), ...Object.values(session.crashes), ...Object.values(session.values)]) f.where = await original(server, f.where);
            sessions.set(id, session);
            mkdirSync(dirname(sessionFile), { recursive: true });
            writeFileSync(sessionFile, JSON.stringify(current()));
            res.statusCode = 204;
          } catch (e) { res.statusCode = 400; server.config.logger.error(`apicontract: ${e.message}`); }
          res.end();
        });
      });
    },
  };

  const transform = {
    name: "apicontract:instrument",
    apply: "serve",
    enforce: "post", // après React et TypeScript : le code est du JavaScript simple
    transform(code, id) {
      const [file, query] = id.split("?");
      if (!/\.(m?[jt]sx?)$/.test(file) || file.includes("/node_modules/") || !file.startsWith(join(root, "src/"))) return null;
      if (query && !/^[tv]=/.test(query)) return null;
      try { return instrument(code, { file: `/${relative(root, file)}` }); } catch (e) {
        this.warn(`apicontract: ${relative(root, file)} not instrumented (${e.message})`);
        return null;
      }
    },
  };
  return [inject, transform];
}
