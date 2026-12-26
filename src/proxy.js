const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
const DEFAULT_PATHS = ["/api", "/socket.io", "/uploads", "/public"];

export const isLocal = (url) => { try { return LOCAL.has(new URL(url).hostname); } catch { return false; } };

const targetOf = (rule) => { const t = typeof rule === "string" ? rule : rule?.target; return typeof t === "string" ? t : t?.href; };

/** Même serveur : ws:// et http:// comptent pour un, localhost et 127.0.0.1 aussi. */
const serverOf = (url) => { const u = new URL(url); return `${LOCAL.has(u.hostname) ? "local" : u.hostname}:${u.port || (/^(https|wss):$/.test(u.protocol) ? 443 : 80)}`; };

/**
 * Règles de relais du serveur d'observation, calquées sur celles du front (server.proxy de Vite) :
 * l'API doit voir les mêmes en-têtes Host et Origin que d'habitude, sinon elle peut refuser les requêtes.
 * api, origin, paths : options de la commande, prioritaires. skipped : chemins ignorés car leur cible n'est pas locale.
 */
export function relay({ proxy: own = {}, port } = {}, { api, origin, paths } = {}) {
  const usual = targetOf(own["/api"]) ?? Object.values(own).map(targetOf).find(isLocal);
  const main = new URL(api ?? (isLocal(usual) ? usual : "http://localhost:3000")).origin;
  const front = new URL(origin ?? `http://localhost:${port ?? 5173}`);
  const proxy = {};
  const skipped = [];
  for (const path of paths ?? [...new Set([...Object.keys(own), ...(Object.keys(own).length ? [] : DEFAULT_PATHS)])]) {
    const rule = typeof own[path] === "string" ? { target: own[path], changeOrigin: true } : own[path];
    const kept = targetOf(rule);
    const same = !kept || !usual || !URL.canParse(kept) || serverOf(kept) === serverOf(usual);
    if (!same && !isLocal(kept)) { skipped.push(path); continue; }
    const changeOrigin = rule ? Boolean(rule.changeOrigin) : true;
    const headers = (request) => {
      if (request.getHeader("origin")) request.setHeader("origin", front.origin);
      if (!changeOrigin) request.setHeader("host", front.host);
    };
    proxy[path] = {
      ...rule,
      target: same ? main : kept,
      changeOrigin,
      ws: rule?.ws ?? path === "/socket.io",
      configure(server, options) {
        rule?.configure?.(server, options);
        server.on("proxyReq", headers);
        server.on("proxyReqWs", headers);
      },
    };
  }
  return { proxy, api: main, skipped };
}
